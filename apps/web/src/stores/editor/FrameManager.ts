import { makeAutoObservable, runInAction } from 'mobx';
import { FrameConnection } from '@/lib/penpal/connection';
import type { PreloadMethods, ParentMethods, LayerNode, MouseEventInfo, KeyboardEventInfo, SerializableDOMRect, PreviewError } from '@/types/preload';
import { createAction, createTextAction, type MoveAction } from '@/types/actions';
import type { EditorEngine } from './EditorEngine';

/**
 * Error severity tier — determines how the error is handled.
 *
 * - 'noise':     Suppressed entirely (HMR chunk errors, hydration warnings).
 * - 'transient': Logged as warning, preview stays alive. Auto-clears on next
 *                successful HMR reload. Does NOT show PreviewUnavailable.
 * - 'fatal':     Real failure (build error, connection exhausted). Shows
 *                PreviewUnavailable with Retry button.
 */
type PreviewErrorTier = 'noise' | 'transient' | 'fatal';

/**
 * State of a single frame connection
 */
export interface FrameState {
    id: string;
    url: string;
    isLoading: boolean;
    isConnected: boolean;
    iframe: HTMLIFrameElement | null;
    /** Preview error if connection or rendering failed */
    previewError: PreviewError | null;
    /** True when preview is unavailable due to errors */
    isPreviewUnavailable: boolean;
}

// ============================================================================
// Connection Constants
// ============================================================================

/** Debounce duration for rapid onLoad events (e.g. HMR cascades) */
const RECONNECT_DEBOUNCE_MS = 600;

/** Max retry attempts for Penpal connection */
const MAX_RETRIES = 10;

/** Delay between retry attempts */
const RETRY_DELAY_MS = 2000;

/** Timeout for readiness probe (waiting for preload script to load) */
const PRELOAD_PROBE_TIMEOUT_MS = 3000;

/** Polling interval for readiness probe */
const PRELOAD_PROBE_INTERVAL_MS = 150;

// ============================================================================
// Error Resilience Constants
// ============================================================================

/** Window (ms) for counting transient errors before escalating to fatal */
const TRANSIENT_ERROR_WINDOW_MS = 8000;

/** Number of transient errors within the window before escalating to fatal */
const TRANSIENT_ERROR_THRESHOLD = 5;

/** How long (ms) after AI generation stops to keep the grace period active */
const AI_GRACE_PERIOD_TAIL_MS = 3000;

/**
 * FrameManager - Manages iframe connections and preload communication
 *
 * This manager handles:
 * 1. Multiple frames (for multi-frame canvas support)
 * 2. Instance-based Penpal connections via FrameConnection
 * 3. Debounced reconnection for HMR resilience
 * 4. Readiness probes before Penpal handshake
 * 5. AbortController-based cancellation for in-progress connections
 *
 * @see visual_editor_architecture.md Section 3.6
 */
export class FrameManager {
    public readonly engine: EditorEngine;

    // ============================================================================
    // Observable State
    // ============================================================================

    /** All registered frames */
    frames: Map<string, FrameState> = new Map();

    /** ID of the currently active frame (receives interactions) */
    activeFrameId: string | null = null;

    /** Increments on every element click — used to trigger frame selection sync even when activeFrameId doesn't change */
    activeFrameClickCount: number = 0;

    /** Penpal connection proxies for each frame (resolved PreloadMethods) */
    public connections: Map<string, PreloadMethods> = new Map();

    /** Wheel event accumulator for smooth scrolling */
    private _wheelAccumulator: { deltaX: number; deltaY: number; ctrlKey: boolean; pending: boolean } | null = null;

    /** Current interact mode state — cached so newly connected frames can be synced */
    private _interactMode: boolean = false;

    /** Whether user is currently scrolling (disables iframe interaction) */
    isScrolling: boolean = false;

    /** Timeout for clearing scroll state */
    private _scrollTimeout: ReturnType<typeof setTimeout> | null = null;

    // ============================================================================
    // Connection Lifecycle State (not observable — internal plumbing)
    // ============================================================================

    /** Per-frame FrameConnection instances */
    private frameConnections: Map<string, FrameConnection> = new Map();

    /** Pending reconnect debounce timers per frame */
    private reconnectTimers: Map<string, ReturnType<typeof setTimeout>> = new Map();

    /** Abort controllers for in-progress connection attempts per frame */
    private connectionAbortControllers: Map<string, AbortController> = new Map();

    /** Generation counter per frame — ensures only the latest connectFrameInternal() loop runs */
    private connectGeneration: Map<string, number> = new Map();

    // ============================================================================
    // Error Resilience State (not observable — internal plumbing)
    // ============================================================================

    /**
     * When true, AI is actively generating frontend code. Transient preview
     * errors are expected (broken intermediate states) and suppressed.
     * Set via setAiGenerating() from the component layer.
     */
    private _aiGenerating: boolean = false;

    /** Timestamp when _aiGenerating was last set to false — grace period tail */
    private _aiGeneratingEndedAt: number = 0;

    /** Rolling window of transient error timestamps per frame — for threshold escalation */
    private _transientErrors: Map<string, number[]> = new Map();

    /** Dedup: last error message per frame — prevents identical consecutive errors */
    private _lastErrorMsg: Map<string, string> = new Map();

    constructor(engine: EditorEngine) {
        this.engine = engine;
        makeAutoObservable(this, {
            engine: false,
            connections: false,
        });

        // Listen for postMessage fallback errors from iframes
        if (typeof window !== 'undefined') {
            window.addEventListener('message', this.handlePostMessage);
        }
    }

    /**
     * Handle postMessage events from iframes (fallback for when Penpal is not connected)
     */
    private handlePostMessage = (event: MessageEvent) => {
        if (event.data?.type === 'DEVERSE_PREVIEW_ERROR' && event.data?.error) {
            const error = event.data.error as PreviewError;

            // Classification + grace period + dedup handled inside handlePreviewError
            // Try to match by iframe source window
            for (const [id, frame] of this.frames) {
                if (frame.iframe?.contentWindow === event.source) {
                    this.handlePreviewError(id, error);
                    return;
                }
            }

            // If no matching frame found, handle for active frame
            if (this.activeFrameId) {
                this.handlePreviewError(this.activeFrameId, error);
            } else {
                console.warn('[FrameManager] Received preview error but no active frame:', error);
            }
        }
    };

    /**
     * Cleanup method - should be called when FrameManager is disposed
     */
    dispose(): void {
        if (typeof window !== 'undefined') {
            window.removeEventListener('message', this.handlePostMessage);
        }

        // Clean up all connection state
        for (const timer of this.reconnectTimers.values()) {
            clearTimeout(timer);
        }
        this.reconnectTimers.clear();

        for (const abort of this.connectionAbortControllers.values()) {
            abort.abort();
        }
        this.connectionAbortControllers.clear();

        for (const conn of this.frameConnections.values()) {
            conn.destroy();
        }
        this.frameConnections.clear();

        if (this._scrollTimeout) {
            clearTimeout(this._scrollTimeout);
            this._scrollTimeout = null;
        }
    }

    // ============================================================================
    // Frame Lifecycle
    // ============================================================================

    /**
     * Register a new frame
     * @param id - Unique frame ID
     * @param url - Initial URL
     */
    registerFrame(id: string, url: string): void {
        runInAction(() => {
            if (this.frames.has(id)) {
                console.warn(`[FrameManager] Frame ${id} already registered`);
                return;
            }

            this.frames.set(id, {
                id,
                url,
                isLoading: true,
                isConnected: false,
                iframe: null,
                previewError: null,
                isPreviewUnavailable: false,
            });

            // Auto-set as active if this is the first frame
            if (!this.activeFrameId) {
                this.activeFrameId = id;
            }
        });

        console.log('[FrameManager] Registered frame:', id);
    }

    /**
     * Remove a frame and clean up its connection
     * @param id - Frame ID to remove
     */
    removeFrame(id: string): void {
        this.disconnectFrameById(id);

        runInAction(() => {
            this.frames.delete(id);
            if (this.activeFrameId === id) {
                this.activeFrameId = this.frames.keys().next().value ?? null;
            }
        });

        console.log('[FrameManager] Removed frame:', id);
    }

    // ============================================================================
    // HMR Selection Restoration
    // ============================================================================

    /**
     * Restore selection after HMR reload
     */
    private restoreSelectionAfterHMR(tree: LayerNode[]): void {
        const availableOids = this.getAllOids(tree);
        const validOids = this.engine.codeManager?.restoreSelectionFromHMR(availableOids);

        if (validOids && validOids.length > 0) {
            validOids.forEach((oid, index) => {
                this.engine.selectionManager.select(oid, index > 0);
            });
            console.log('[FrameManager] Restored selection after HMR:', validOids);
        }
    }

    /**
     * Get all OIDs from a layer tree recursively
     */
    private getAllOids(nodes: LayerNode[]): Set<string> {
        const oids = new Set<string>();
        const traverse = (nodeList: LayerNode[]) => {
            for (const node of nodeList) {
                if (node.oid) oids.add(node.oid);
                if (node.children && node.children.length > 0) traverse(node.children);
            }
        };
        traverse(nodes);
        return oids;
    }

    /**
     * Update the iframe DOM reference for a frame
     */
    setFrameIframe(id: string, iframe: HTMLIFrameElement): void {
        runInAction(() => {
            const frame = this.frames.get(id);
            if (frame) {
                frame.iframe = iframe;
            }
        });
    }

    /**
     * Get the iframe element for a frame
     */
    getFrameIframe(id: string): HTMLIFrameElement | null {
        return this.frames.get(id)?.iframe ?? null;
    }

    /**
     * Set the currently active frame (focused)
     */
    setActiveFrame(id: string): void {
        if (this.frames.has(id)) {
            runInAction(() => {
                this.activeFrameId = id;
                this.activeFrameClickCount++;
            });
        }
    }

    // ============================================================================
    // Error Handling — Tiered Classification + Grace Period + Auto-Recovery
    // ============================================================================

    /**
     * Notify FrameManager that the AI agent is generating frontend code.
     * While active (+ a short tail after), transient preview errors are
     * suppressed because broken intermediate states are expected.
     *
     * Called from PreviewFrame / Frame component layer which has access
     * to ChatStore.isVisualEditingAllowed.
     */
    setAiGenerating(active: boolean): void {
        this._aiGenerating = active;
        if (!active) {
            this._aiGeneratingEndedAt = Date.now();
            // Gap 3: schedule transient error counter reset after the grace period tail
            // expires. Errors during AI generation are expected noise — don't let them
            // count against the post-generation error budget.
            setTimeout(() => {
                this._transientErrors.clear();
                this._lastErrorMsg.clear();
                console.debug('[FrameManager] Cleared transient error counters after AI grace period');
            }, AI_GRACE_PERIOD_TAIL_MS);
        }
    }

    /** Whether we're inside the AI generation grace period */
    private isInAiGracePeriod(): boolean {
        if (this._aiGenerating) return true;
        // Short tail after generation ends — let final HMR settle
        return (Date.now() - this._aiGeneratingEndedAt) < AI_GRACE_PERIOD_TAIL_MS;
    }

    /**
     * Classify a preview error into a tier.
     *
     * Tier 1 (noise):     Internal HMR/Turbopack bookkeeping — suppress entirely.
     * Tier 2 (transient): Runtime errors that don't necessarily break the app.
     *                      Logged but preview stays alive. Auto-clears on next HMR.
     * Tier 3 (fatal):     Build failures, connection exhaustion — show PreviewUnavailable.
     */
    private classifyError(error: PreviewError): PreviewErrorTier {
        const msg = error.message || '';

        // ── Tier 1: Noise — suppress completely ────────────────────────
        if (
            // Turbopack can't find <link> element for a CSS chunk during HMR
            msg.includes('No link element found for chunk') ||
            // Turbopack chunk loading failures during rapid file changes
            msg.includes('Failed to load chunk') ||
            // Webpack HMR update manifest not found (stale hash)
            msg.includes('Loading hot update chunk') ||
            msg.includes('ChunkLoadError') ||
            // React hydration mismatches during HMR (non-fatal)
            msg.includes('Hydration failed') ||
            msg.includes('hydrating') ||
            // Next.js dev overlay noise
            msg.includes('__next-route-announcer') ||
            // Cancelled fetch during HMR navigation
            msg.includes('AbortError') ||
            msg.includes('The operation was aborted') ||
            // Turbopack module resolution during rebuild
            msg.includes('Cannot find module') && msg.includes('turbopack')
        ) {
            return 'noise';
        }

        // ── Tier 3: Fatal — real build failures or connection death ────
        if (
            error.type === 'BUILD_ERROR' ||
            error.type === 'CONNECTION_FAILED' ||
            // Next.js compilation errors (typically surfaced as RUNTIME_ERROR with these patterns)
            msg.includes('Module build failed') ||
            msg.includes('SyntaxError') ||
            msg.includes('Unexpected token')
        ) {
            return 'fatal';
        }

        // ── Tier 2: Transient — everything else ────────────────────────
        // RUNTIME_ERROR, PROMISE_REJECTION, UNKNOWN — the app may still be
        // functional. Log it, keep the iframe alive.
        return 'transient';
    }

    /**
     * Central error handler — classifies the error and responds accordingly.
     *
     * - noise:     dropped silently
     * - transient: logged as warning, iframe stays alive, auto-clears on next HMR
     * - fatal:     kills preview with PreviewUnavailable UI
     *
     * During AI generation grace period, transient errors are also dropped
     * because broken intermediate file states are expected.
     */
    handlePreviewError(id: string, error: PreviewError): void {
        const frame = this.frames.get(id);
        if (!frame) return;

        const tier = this.classifyError(error);

        // ── Noise: drop silently ───────────────────────────────────────
        if (tier === 'noise') {
            if (process.env.NODE_ENV === 'development') {
                console.debug('[FrameManager] Suppressed noise:', error.message.slice(0, 120));
            }
            return;
        }

        // ── Dedup: skip identical consecutive errors for the same frame ─
        const lastMsg = this._lastErrorMsg.get(id);
        if (lastMsg === error.message) {
            return;
        }
        this._lastErrorMsg.set(id, error.message);

        // ── Transient: log but keep preview alive ──────────────────────
        if (tier === 'transient') {
            // During AI grace period, suppress entirely — intermediate states are expected
            if (this.isInAiGracePeriod()) {
                if (process.env.NODE_ENV === 'development') {
                    console.debug('[FrameManager] Suppressed transient error (AI generating):', error.message.slice(0, 120));
                }
                return;
            }

            // Track for threshold escalation
            const now = Date.now();
            const timestamps = this._transientErrors.get(id) || [];
            timestamps.push(now);
            // Prune old entries outside the window
            const cutoff = now - TRANSIENT_ERROR_WINDOW_MS;
            const recent = timestamps.filter(t => t >= cutoff);
            this._transientErrors.set(id, recent);

            // If too many transient errors in the window, escalate to fatal
            if (recent.length >= TRANSIENT_ERROR_THRESHOLD) {
                console.warn(
                    `[FrameManager] ${recent.length} transient errors in ${TRANSIENT_ERROR_WINDOW_MS}ms — escalating to fatal`
                );
                this._transientErrors.delete(id);
                this.applyFatalError(id, frame, error);
                return;
            }

            // Log as warning, but do NOT kill the preview
            this.engine.errorManager.report(
                `Preview warning: ${error.message}`,
                'warning',
                'Preview'
            );
            console.warn('[FrameManager] Transient preview error:', error.type, error.message);
            return;
        }

        // ── Fatal: kill preview ────────────────────────────────────────
        // Even fatal errors are suppressed during AI generation — the AI
        // will likely fix the build error in the next file write.
        if (this.isInAiGracePeriod()) {
            this.engine.errorManager.report(
                `Preview error (deferred): ${error.message}`,
                'warning',
                'Preview'
            );
            console.warn('[FrameManager] Deferred fatal error (AI generating):', error.message.slice(0, 120));
            return;
        }

        this.applyFatalError(id, frame, error);
    }

    /**
     * Apply a fatal error — sets isPreviewUnavailable and kills the connection.
     */
    private applyFatalError(id: string, frame: FrameState, error: PreviewError): void {
        runInAction(() => {
            frame.previewError = error;
            frame.isPreviewUnavailable = true;
            frame.isLoading = false;
            frame.isConnected = false;
        });

        this.engine.errorManager.report(
            `Preview Error: ${error.message}`,
            'error',
            'Preview'
        );

        console.error('[FrameManager] Fatal preview error:', error.type, error.message, error.stack || '');
    }

    /**
     * Clear preview error state for a frame.
     * Also resets transient error tracking and dedup state.
     */
    clearPreviewError(id: string): void {
        const frame = this.frames.get(id);
        if (!frame) return;

        runInAction(() => {
            frame.previewError = null;
            frame.isPreviewUnavailable = false;
        });

        // Reset error tracking for this frame
        this._transientErrors.delete(id);
        this._lastErrorMsg.delete(id);
    }

    /**
     * Retry connecting to a frame after an error.
     * Reloads the iframe and uses the debounced reconnection flow.
     */
    retryFrame(id: string): void {
        const frame = this.frames.get(id);
        if (!frame?.iframe) return;

        // Clear error state
        this.clearPreviewError(id);

        runInAction(() => {
            frame.isLoading = true;
        });

        // Reload the iframe — onLoad will trigger requestConnect via Frame.tsx
        frame.iframe.src = frame.url;
    }

    // ============================================================================
    // Connection Management — Debounced + Resilient
    // ============================================================================

    /**
     * Request a connection to a frame. **Debounced** to handle rapid HMR reloads.
     *
     * This is the primary entry point called from Frame.tsx on every iframe onLoad.
     * Multiple calls within RECONNECT_DEBOUNCE_MS coalesce into a single
     * connection attempt, preventing cascade failures during AI code generation.
     *
     * @param id - Frame ID to connect
     */
    requestConnect(id: string): void {
        // 1. Abort any in-progress connection attempt for this frame
        const existingAbort = this.connectionAbortControllers.get(id);
        if (existingAbort) {
            existingAbort.abort();
            this.connectionAbortControllers.delete(id);
        }

        // 2. Clear any pending debounce timer
        const existingTimer = this.reconnectTimers.get(id);
        if (existingTimer) {
            clearTimeout(existingTimer);
            this.reconnectTimers.delete(id);
        }

        // 3. Destroy old FrameConnection instance
        const oldConn = this.frameConnections.get(id);
        if (oldConn) {
            oldConn.destroy();
            this.frameConnections.delete(id);
            this.connections.delete(id);
        }

        // 4. Set loading state immediately
        const frame = this.frames.get(id);
        if (frame) {
            runInAction(() => {
                frame.isLoading = true;
                frame.isConnected = false;
                // Clear previous preview errors on new connection attempt
                frame.previewError = null;
                frame.isPreviewUnavailable = false;
            });
        }

        // 5. Debounce: wait for reloads to settle before actually connecting
        const timer = setTimeout(() => {
            this.reconnectTimers.delete(id);
            this.connectFrameInternal(id);
        }, RECONNECT_DEBOUNCE_MS);

        this.reconnectTimers.set(id, timer);
    }

    /**
     * Internal connection logic with readiness probe, instance-based Penpal,
     * and AbortController-based cancellation.
     *
     * NOT called directly — use requestConnect() which adds debouncing.
     *
     * Uses a generation token to prevent stale retry loops from a previous
     * requestConnect() call from interfering with the current one.
     */
    private async connectFrameInternal(id: string): Promise<PreloadMethods | null> {
        const frame = this.frames.get(id);
        if (!frame?.iframe) {
            console.warn('[FrameManager] Cannot connect: Invalid frame or missing iframe element:', id);
            return null;
        }

        // Bump generation — any older connectFrameInternal() loop for this frame
        // will see a stale generation and bail out.
        const generation = (this.connectGeneration.get(id) ?? 0) + 1;
        this.connectGeneration.set(id, generation);

        // Create AbortController for this attempt chain
        const abortController = new AbortController();
        this.connectionAbortControllers.set(id, abortController);

        // Build parent methods once for all retries
        const parentMethods = this.buildParentMethods(id);

        /** Check if this loop is still the current one */
        const isStale = () =>
            abortController.signal.aborted || this.connectGeneration.get(id) !== generation;

        let lastError: Error | null = null;

        for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
            // Check both abort AND generation before each attempt
            if (isStale()) {
                console.log(`[FrameManager] Connection for ${id} superseded (gen ${generation})`);
                return null;
            }

            // Gap 2: Don't burn retries against a preview that's intentionally broken.
            // While AI is generating, intermediate file states are expected to be broken.
            // Wait for the grace period to fully expire before attempting connection.
            if (this.isInAiGracePeriod()) {
                const waitMs = AI_GRACE_PERIOD_TAIL_MS + 200; // +200ms buffer after tail
                console.debug(`[FrameManager] AI generating — deferring connection attempt for ${id} by ${waitMs}ms`);
                await this.abortableDelay(waitMs, abortController.signal);
                if (isStale()) return null;
            }

            try {
                // ── Cleanup previous attempt's FrameConnection ───────────
                const prevConn = this.frameConnections.get(id);
                if (prevConn && !prevConn.isDestroyed()) {
                    prevConn.destroy();
                    this.frameConnections.delete(id);
                }

                // ── Phase 0: Fast container health check ────────────────
                // Runs on every attempt. On attempt 1, a failure throws a
                // recoverable error so the retry loop picks it up — this guards
                // against brief HMR-related TCP drops being mistaken for a dead
                // container. On attempt 2+, two consecutive failures mean the
                // container is genuinely unreachable → fail fast with CONNECTION_FAILED.
                if (!frame.iframe || !frame.iframe.contentWindow) {
                    throw new Error('Iframe not ready');
                }
                try {
                    const ctrl = new AbortController();
                    const timer = setTimeout(() => ctrl.abort(), 3000);
                    // Use no-cors mode — preview URLs are cross-origin
                    // (e.g. localhost:3000 → e30088e1.localhost:8081).
                    // With no-cors the response is opaque (status=0, type='opaque')
                    // but a successful fetch proves the server is reachable.
                    // Only a genuine network error (ERR_CONNECTION_REFUSED, DNS
                    // failure, timeout) throws — that's what we want to catch.
                    await fetch(frame.url, {
                        method: 'HEAD',
                        mode: 'no-cors',
                        signal: ctrl.signal,
                        cache: 'no-store',
                    }).finally(() => clearTimeout(timer));
                    // With no-cors, status is always 0 for opaque responses.
                    // We can't distinguish 502 from 200, but if fetch resolved
                    // at all, the server is reachable — let the probe handle the rest.
                } catch (fetchErr) {
                    // Network-level failure (ERR_CONNECTION_REFUSED, timeout, etc.)
                    if (attempt >= 2) {
                        // Two consecutive health-check failures → container is genuinely down.
                        // Fail fast so the sleep overlay appears immediately.
                        runInAction(() => {
                            frame.isLoading = false;
                            frame.isConnected = false;
                        });
                        this.handlePreviewError(id, {
                            type: 'CONNECTION_FAILED',
                            message: 'Container unreachable',
                            timestamp: Date.now(),
                        });
                        return null;
                    }
                    // Attempt 1: treat as a recoverable error so HMR flaps don't
                    // immediately trigger the sleep overlay.
                    throw new Error('Container unreachable (retrying)');
                }
                if (isStale()) return null;

                // ── Phase 1: Readiness Probe (cross-origin safe) ─────────
                // Compute target origin early — used for both PING and Penpal connection
                const targetOrigin = new URL(frame.url, window.location.href).origin;

                try {
                    // Scale probe timeout for later attempts — give slow apps more time
                    const probeTimeout = PRELOAD_PROBE_TIMEOUT_MS + (attempt - 1) * 2000;
                    await this.pingPreload(frame.iframe, probeTimeout, PRELOAD_PROBE_INTERVAL_MS, targetOrigin, abortController.signal);
                } catch (probeErr) {
                    const msg = probeErr instanceof Error ? probeErr.message : '';
                    if (msg.includes('aborted')) throw probeErr;
                    throw new Error(`Preload script not responding in iframe "${id}"`);
                }

                // Check stale after probe
                if (isStale()) return null;

                // ── Phase 1.5: Signal child to reset stale Penpal connection ──
                // After HMR or parent-side reconnection, the child's old Penpal
                // connection is stale and won't respond to new handshake messages.
                // RECONNECT tells the child to destroy its old connection and
                // create a fresh one ready for the handshake.
                try {
                    frame.iframe.contentWindow?.postMessage(
                        { type: 'DEVERSE_RECONNECT' },
                        targetOrigin
                    );
                } catch {
                    // iframe may have been destroyed between probe and here
                }
                // Brief delay for child to destroy old connection and create new one
                await this.abortableDelay(150, abortController.signal);
                if (isStale()) return null;

                // ── Phase 2: Create FrameConnection Instance ──────────────
                const conn = new FrameConnection({
                    targetOrigin,
                    timeout: 10000,
                    debug: process.env.NODE_ENV === 'development',
                });

                this.frameConnections.set(id, conn);

                // ── Phase 3: Penpal Handshake ─────────────────────────────
                const preload = await conn.connect(frame.iframe, parentMethods);

                // Check stale after handshake
                if (isStale()) {
                    conn.destroy();
                    this.frameConnections.delete(id);
                    return null;
                }

                // ── Success ───────────────────────────────────────────────
                this.connections.set(id, preload);

                runInAction(() => {
                    frame.isLoading = false;
                    frame.isConnected = true;
                    frame.previewError = null;
                    frame.isPreviewUnavailable = false;
                });

                // Gap 3: clear the transient error counter on successful connection
                // so errors from the last broken state don't contaminate this session.
                this._transientErrors.delete(id);
                this._lastErrorMsg.delete(id);

                console.log(
                    '[FrameManager] Connected to frame:', id,
                    attempt > 1 ? `(after ${attempt} attempts)` : ''
                );

                // Sync interact mode to newly connected frame
                if (this._interactMode) {
                    preload.setInteractMode(true).catch(() => {});
                }

                // Initial DOM process — fail the connection if this fails
                // so the user doesn't see a stale layer tree
                const tree = await preload.processDom();
                this.engine.elementsManager.updateLayerTree(tree, id);

                return preload;

            } catch (error) {
                lastError = error as Error;

                if (isStale()) return null;

                if (attempt < MAX_RETRIES) {
                    // Exponential backoff: 2s → 3s → 4.5s → 6.75s → 8s (capped)
                    const delay = Math.min(RETRY_DELAY_MS * Math.pow(1.5, attempt - 1), 8000);
                    console.warn(
                        `[FrameManager] Connection attempt ${attempt}/${MAX_RETRIES} for ${id} failed:`,
                        lastError.message,
                        `| Retrying in ${Math.round(delay)}ms...`
                    );
                    // Abort-aware delay — resolves immediately on abort
                    await this.abortableDelay(delay, abortController.signal);
                }
            }
        }

        // ── All retries exhausted ─────────────────────────────────────────
        if (isStale()) return null;

        runInAction(() => {
            frame.isLoading = false;
            frame.isConnected = false;
        });

        console.error('[FrameManager] Connection failed after', MAX_RETRIES, 'attempts:', lastError);

        this.handlePreviewError(id, {
            type: 'CONNECTION_FAILED',
            message: lastError?.message || `Connection failed after ${MAX_RETRIES} attempts`,
            stack: lastError?.stack,
            timestamp: Date.now(),
        });

        return null;
    }

    /**
     * Delay that resolves immediately when the AbortSignal fires.
     * Prevents stale retry loops from sleeping through their full delay
     * when a new HMR reload has already superseded them.
     */
    private abortableDelay(ms: number, signal: AbortSignal): Promise<void> {
        return new Promise((resolve) => {
            if (signal.aborted) { resolve(); return; }
            const timeout = setTimeout(() => { onDone(); }, ms);
            const onAbort = () => { onDone(); };
            const onDone = () => {
                clearTimeout(timeout);
                signal.removeEventListener('abort', onAbort);
                resolve();
            };
            signal.addEventListener('abort', onAbort);
        });
    }

    /**
     * Legacy connectFrame — kept for backward compat (e.g. retryFrame).
     * Internally calls requestConnect but returns a Promise.
     * Prefer requestConnect() for fire-and-forget usage from Frame.tsx.
     */
    async connectFrame(id: string): Promise<PreloadMethods | null> {
        this.requestConnect(id);

        // Wait for connection to complete (or fail)
        return new Promise((resolve) => {
            const checkInterval = setInterval(() => {
                const frame = this.frames.get(id);
                if (!frame) {
                    clearInterval(checkInterval);
                    resolve(null);
                    return;
                }
                // Connection succeeded
                if (frame.isConnected && this.connections.has(id)) {
                    clearInterval(checkInterval);
                    resolve(this.connections.get(id) ?? null);
                    return;
                }
                // Connection failed (not loading + not connected)
                if (!frame.isLoading && !frame.isConnected) {
                    clearInterval(checkInterval);
                    resolve(null);
                    return;
                }
            }, 200);

            // Safety timeout: don't hang forever
            setTimeout(() => {
                clearInterval(checkInterval);
                resolve(this.connections.get(id) ?? null);
            }, (MAX_RETRIES * RETRY_DELAY_MS) + PRELOAD_PROBE_TIMEOUT_MS + RECONNECT_DEBOUNCE_MS + 5000);
        });
    }

    /**
     * Disconnect a specific frame — cleans up all connection state
     */
    disconnectFrameById(id: string): void {
        // Abort any in-progress connection
        const abort = this.connectionAbortControllers.get(id);
        if (abort) {
            abort.abort();
            this.connectionAbortControllers.delete(id);
        }

        // Clear debounce timer
        const timer = this.reconnectTimers.get(id);
        if (timer) {
            clearTimeout(timer);
            this.reconnectTimers.delete(id);
        }

        // Destroy the FrameConnection instance
        const conn = this.frameConnections.get(id);
        if (conn) {
            conn.destroy();
            this.frameConnections.delete(id);
        }

        // Remove preload methods proxy
        this.connections.delete(id);

        const frame = this.frames.get(id);
        if (frame) {
            runInAction(() => {
                frame.isConnected = false;
            });
        }
    }

    /**
     * Disconnect all frames
     */
    disconnectAll(): void {
        for (const id of this.frames.keys()) {
            this.disconnectFrameById(id);
        }
        this.connections.clear();

        runInAction(() => {
            this.frames.clear();
            this.activeFrameId = null;
        });
    }

    // ============================================================================
    // Readiness Probe (cross-origin safe)
    // ============================================================================

    /**
     * Ping the preload script inside the iframe using postMessage.
     * Sends DEVERSE_PING repeatedly until it gets a DEVERSE_PONG back
     * with `ready: true` (meaning init() has been called in the preload).
     * This works across origins (unlike accessing iframe.contentWindow globals).
     *
     * @param iframe - The iframe element
     * @param timeoutMs - Maximum time to wait for a ready pong
     * @param intervalMs - How often to send ping messages
     * @param targetOrigin - The iframe's origin for secure postMessage targeting
     * @param signal - Optional AbortSignal to cancel the probe early
     * @returns Promise that resolves when ready pong is received, rejects on timeout or abort
     */
    private pingPreload(
        iframe: HTMLIFrameElement,
        timeoutMs: number,
        intervalMs: number,
        targetOrigin: string,
        signal?: AbortSignal
    ): Promise<void> {
        return new Promise((resolve, reject) => {
            let settled = false;

            const onMessage = (event: MessageEvent) => {
                // Verify the pong came from the correct iframe AND init() has been called
                if (
                    event.data?.type === 'DEVERSE_PONG' &&
                    event.data?.ready === true &&
                    event.source === iframe.contentWindow
                ) {
                    settled = true;
                    cleanup();
                    resolve();
                }
            };

            const onAbort = () => {
                if (!settled) {
                    settled = true;
                    cleanup();
                    reject(new Error('Preload ping aborted'));
                }
            };

            const cleanup = () => {
                window.removeEventListener('message', onMessage);
                clearInterval(pingInterval);
                clearTimeout(timeout);
                signal?.removeEventListener('abort', onAbort);
            };

            // Check if already aborted
            if (signal?.aborted) {
                reject(new Error('Preload ping aborted'));
                return;
            }

            // Listen for abort
            signal?.addEventListener('abort', onAbort);

            // Listen for pong
            window.addEventListener('message', onMessage);

            // Send pings at regular intervals
            const sendPing = () => {
                if (settled) return;
                try {
                    iframe.contentWindow?.postMessage({ type: 'DEVERSE_PING' }, targetOrigin);
                } catch {
                    // iframe may have been destroyed
                }
            };

            // Send first ping immediately
            sendPing();
            const pingInterval = setInterval(sendPing, intervalMs);

            // Timeout
            const timeout = setTimeout(() => {
                if (!settled) {
                    settled = true;
                    cleanup();
                    reject(new Error(`Preload ping timed out after ${timeoutMs}ms`));
                }
            }, timeoutMs);
        });
    }

    // ============================================================================
    // Parent Methods Builder
    // ============================================================================

    /**
     * Build the ParentMethods object that gets exposed to the iframe's preload.
     * Extracted from connectFrame for clarity — the methods are identical.
     */
    private buildParentMethods(id: string): ParentMethods {
        return {
            onDomProcessed: (tree: LayerNode[]) => {
                this.engine.elementsManager.updateLayerTree(tree, id);
                this.restoreSelectionAfterHMR(tree);
            },
            onElementClicked: (oid: string, event: MouseEventInfo) => {
                // Set this frame as active so breakpoint-aware styling uses the correct width
                this.setActiveFrame(id);
                this.engine.selectionManager.select(oid, event.shiftKey);
            },
            onElementHovered: (oid: string | null) => {
                this.engine.selectionManager.hover(oid, id);
            },
            onWindowResized: (width: number, height: number) => {
                console.log(`[FrameManager] Frame ${id} resized to ${width}x${height}`);
                // Re-process DOM to get updated element rects after viewport reflow
                const preload = this.connections.get(id);
                if (preload) {
                    preload.processDom().then(tree => {
                        this.engine.elementsManager.updateLayerTree(tree, id);
                    }).catch(() => {});
                }
            },
            onDomMutated: (tree: LayerNode[]) => {
                this.engine.elementsManager.updateLayerTree(tree, id);
            },
            onElementDoubleClicked: (oid: string, _event: MouseEventInfo) => {
                console.log('[FrameManager] Double click:', oid);
            },
            onKeyboardShortcut: (event: KeyboardEventInfo) => {
                console.log('[FrameManager] Shortcut:', event.key);
            },
            onPreloadReady: () => {
                console.log(`[FrameManager] Preload ready for frame ${id}`);
            },
            onDragStart: (oid: string) => {
                this.engine.dragManager.startDrag(oid);
            },
            onDragMove: (x: number, y: number, dropInfo) => {
                this.engine.dragManager.updateDrag(x, y, dropInfo);
            },
            onDragEnd: (dropInfo) => {
                if (dropInfo && this.engine.dragManager.dragState.dragOid) {
                    const dragOid = this.engine.dragManager.dragState.dragOid;

                    const afterState: MoveAction['after'] = {
                        parentOid: dropInfo.parentOid,
                        index: dropInfo.index
                    };

                    if (dropInfo.isAbsolute && dropInfo.relativePosition) {
                        afterState.position = {
                            top: `${dropInfo.relativePosition.y}px`,
                            left: `${dropInfo.relativePosition.x}px`
                        };
                    }

                    const action = createAction<MoveAction>({
                        type: 'move',
                        targetOid: dragOid,
                        filePath: '',
                        description: dropInfo.isAbsolute
                            ? `Position element at (${dropInfo.relativePosition?.x ?? 0}, ${dropInfo.relativePosition?.y ?? 0})`
                            : `Move element to index ${dropInfo.index}`,
                        before: {
                            parentOid: '',
                            index: -1
                        },
                        after: afterState
                    });

                    const currentParent = this.engine.elementsManager.findParentNode(dragOid);
                    if (currentParent) {
                        action.before.parentOid = currentParent.oid;
                        const childIndex = currentParent.children.findIndex(c => c.oid === dragOid);
                        if (childIndex !== -1) {
                            action.before.index = childIndex;
                        }
                    }

                    this.engine.actionManager.recordAction(action);
                }
                this.engine.dragManager.endDrag();
            },
            onTextEditStart: (info: {
                oid: string;
                text: string;
                rect: { left: number; top: number; width: number; height: number };
                styles: {
                    fontSize: string;
                    fontWeight: string;
                    fontFamily: string;
                    color: string;
                    textAlign: 'left' | 'center' | 'right';
                    lineHeight: string;
                };
            }) => {
                this.engine.elementsManager.startTextEdit(info);
                console.log('[FrameManager] Text edit start:', info.oid);
            },
            onWheel: (deltaX: number, deltaY: number, ctrlKey: boolean) => {
                runInAction(() => {
                    this.isScrolling = true;
                });

                if (this._scrollTimeout) {
                    clearTimeout(this._scrollTimeout);
                }

                this._scrollTimeout = setTimeout(() => {
                    runInAction(() => {
                        this.isScrolling = false;
                    });
                }, 150);

                if (!this._wheelAccumulator) {
                    this._wheelAccumulator = { deltaX: 0, deltaY: 0, ctrlKey: false, pending: false };
                }

                this._wheelAccumulator.deltaX += deltaX;
                this._wheelAccumulator.deltaY += deltaY;
                this._wheelAccumulator.ctrlKey = ctrlKey;

                if (!this._wheelAccumulator.pending) {
                    this._wheelAccumulator.pending = true;
                    requestAnimationFrame(() => {
                        const acc = this._wheelAccumulator!;
                        const canvasEl = document.querySelector('[data-canvas-container]');
                        if (canvasEl) {
                            const event = new WheelEvent('wheel', {
                                deltaX: acc.deltaX,
                                deltaY: acc.deltaY,
                                ctrlKey: acc.ctrlKey,
                                bubbles: true,
                                cancelable: true,
                            });
                            canvasEl.dispatchEvent(event);
                        }
                        acc.deltaX = 0;
                        acc.deltaY = 0;
                        acc.pending = false;
                    });
                }
            },
            onTextChanged: async (oid: string, oldText: string, newText: string) => {
                console.log('[FrameManager] Inline text changed:', oid, oldText, '->', newText);

                const action = createTextAction(
                    oid,
                    '',
                    oldText,
                    newText,
                    `Edit text: "${oldText.slice(0, 20)}..." → "${newText.slice(0, 20)}..."`
                );

                try {
                    await this.engine.actionManager.recordAction(action);
                    console.log('[FrameManager] Text edit action recorded successfully');
                } catch (error) {
                    console.error('[FrameManager] Failed to record text action:', error);
                }
            },
            onElementRectUpdated: (oid: string, rect: SerializableDOMRect) => {
                this.engine.elementsManager.updateElementRect(oid, rect, id);
            },
            onPreviewError: (error: PreviewError) => {
                // Classification + grace period + dedup handled inside handlePreviewError
                this.handlePreviewError(id, error);
            },
        };
    }

    // ============================================================================
    // Accessors
    // ============================================================================

    /**
     * Get the preload methods for the ACTIVE frame
     */
    getPreload(): PreloadMethods | null {
        if (!this.activeFrameId) return null;
        return this.connections.get(this.activeFrameId) ?? null;
    }

    /**
     * Get preload methods for a specific frame
     */
    getPreloadForFrame(id: string): PreloadMethods | null {
        return this.connections.get(id) ?? null;
    }

    /**
     * Re-process DOM for all connected frames to refresh element rects.
     * Call after frame resize or any layout-affecting change.
     */
    async refreshAllFrameRects(): Promise<void> {
        const tasks: Promise<void>[] = [];
        for (const [id, preload] of this.connections) {
            tasks.push(
                preload.processDom().then(tree => {
                    this.engine.elementsManager.updateLayerTree(tree, id);
                }).catch(() => { /* frame may have disconnected */ })
            );
        }
        await Promise.all(tasks);
    }

    /**
     * Toggle interact mode on all connected preloads.
     * When enabled, preloads stop intercepting events so the app works normally.
     */
    setInteractMode(enabled: boolean): void {
        this._interactMode = enabled;
        for (const preload of this.connections.values()) {
            preload.setInteractMode(enabled).catch(() => { /* frame may have disconnected */ });
        }
    }

    // ============================================================================
    // Computed Properties
    // ============================================================================

    get activeFrame(): FrameState | null {
        if (!this.activeFrameId) return null;
        return this.frames.get(this.activeFrameId) ?? null;
    }

    get isConnected(): boolean {
        return this.activeFrame?.isConnected ?? false;
    }

    get frameCount(): number {
        return this.frames.size;
    }
}
