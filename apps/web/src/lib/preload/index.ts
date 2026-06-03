/**
 * Preload Script Main Entry Point
 * 
 * This is the main entry point for the preload script that runs
 * inside the user's iframe (their Next.js app). It:
 * 
 * 1. Establishes Penpal connection with the parent DEVERSE editor
 * 2. Exposes all preload methods for the parent to call
 * 3. Sets up event listeners for user interactions
 * 4. Triggers initial DOM processing and sends layer tree to parent
 * 
 * This file is bundled by esbuild into a single IIFE file.
 */

import { connect, WindowMessenger } from 'penpal';

import type {
    PreloadMethods,
    ParentMethods,
    LayerNode,
    ElementInfo,
    SerializableDOMRect,
    PreviewError,
    PreviewErrorType
} from '@/types/preload';
import { processDom, getElementByOid as getElement, expandNode, softDeleteElement, restoreDeletedElement, updateAttribute } from './dom';
import {
    updateStyle,
    getComputedStyles,
    clearStyles,
    getStylesheet,
    removeStylesheet,
    invalidateStyleCache,
    clearStyleCache,
    batchUpdateStyles,
    updateMultipleStyles
} from './styles';
import { setupEventListeners, cleanupEventListeners, setInteractMode, type AsyncParentMethods } from './events';

// ============================================================================
// Module State
// ============================================================================

/** The remote parent methods from Penpal connection */
let parentMethods: AsyncParentMethods | null = null;

/** Whether the preload script has been initialized (connected at least once) */
let isInitialized = false;

/** Whether error handlers have been installed (only once per page) */
let errorHandlersInstalled = false;

/** Whether init() has been called (DOM ready, error handlers installed, connection starting) */
let initCalled = false;

/** Cached parent origin from first PING message — used instead of '*' for postMessage security */
let parentOrigin: string = '*';

/** Highlight overlay element */
let highlightOverlay: HTMLDivElement | null = null;

// ============================================================================
// Connection Retry State
// ============================================================================

/** Current connection attempt number */
let connectionAttempt = 0;

/** Pending retry timer */
let retryTimer: ReturnType<typeof setTimeout> | null = null;

/** Current in-flight Penpal connection (so we can destroy it between retries) */
let currentConnection: { promise: Promise<unknown>; destroy: () => void } | null = null;

/** Max retry attempts before giving up */
const MAX_CONNECT_RETRIES = 20;

/** Base delay for exponential backoff (ms) */
const BASE_RETRY_DELAY_MS = 500;

/** Maximum delay between retries (ms) */
const MAX_RETRY_DELAY_MS = 5000;

// ============================================================================
// Error Reporting (Penpal Resilience)
// ============================================================================

/**
 * Report an error to the parent editor.
 * Uses Penpal if connected, falls back to postMessage for resilience.
 */
function reportErrorToParent(type: PreviewErrorType, message: string, source?: string, line?: number, col?: number, stack?: string): void {
    const error: PreviewError = {
        type,
        message,
        source,
        line,
        col,
        stack,
        timestamp: Date.now(),
    };

    if (parentMethods && typeof parentMethods.onPreviewError === 'function') {
        // Use Penpal connection if available
        parentMethods.onPreviewError(error).catch((e) => {
            console.error('[DEVERSE Preload] Failed to report error via Penpal:', e);
            // Fallback to postMessage
            sendErrorViaPostMessage(error);
        });
    } else {
        // Fallback: direct postMessage to parent
        sendErrorViaPostMessage(error);
    }
}

/**
 * Send error to parent via postMessage (fallback when Penpal not connected).
 */
function sendErrorViaPostMessage(error: PreviewError): void {
    try {
        window.parent.postMessage({
            type: 'DEVERSE_PREVIEW_ERROR',
            error,
        }, parentOrigin);
    } catch (e) {
        console.error('[DEVERSE Preload] Failed to send error via postMessage:', e);
    }
}

/**
 * Check if an error message is HMR/Turbopack noise that should not be
 * reported to the parent editor. Filtering at source avoids unnecessary
 * cross-iframe traffic and prevents the parent from processing junk.
 */
function isPreloadNoise(msg: string): boolean {
    return (
        // Turbopack CSS chunk reload during HMR
        msg.includes('No link element found for chunk') ||
        // Turbopack/webpack chunk loading during rapid file changes
        msg.includes('Failed to load chunk') ||
        msg.includes('Loading hot update chunk') ||
        msg.includes('ChunkLoadError') ||
        // React hydration mismatches (non-fatal, expected during HMR)
        msg.includes('Hydration failed') ||
        msg.includes('hydrating') ||
        // Cancelled fetches during HMR navigation
        msg.includes('AbortError') ||
        msg.includes('The operation was aborted') ||
        // Next.js dev overlay internal noise
        msg.includes('__next-route-announcer')
    );
}

/**
 * Setup global error handlers to catch runtime errors.
 * These run even when React/Next.js fails to load.
 */
function setupErrorHandlers(): void {
    // Catch synchronous JavaScript errors
    window.onerror = (message, source, lineno, colno, error) => {
        const errorMessage = typeof message === 'string' ? message : 'Unknown error';

        // Drop noise at source — don't even send across the iframe boundary
        if (isPreloadNoise(errorMessage)) return false;

        reportErrorToParent(
            'RUNTIME_ERROR',
            errorMessage,
            source ?? undefined,
            lineno ?? undefined,
            colno ?? undefined,
            error?.stack
        );
        // Don't prevent default handling
        return false;
    };

    // Catch unhandled promise rejections
    window.addEventListener('unhandledrejection', (event) => {
        const reason = event.reason;
        const message = reason?.message || reason?.toString() || 'Unhandled promise rejection';

        // Drop noise at source
        if (isPreloadNoise(message)) return;

        reportErrorToParent(
            'PROMISE_REJECTION',
            message,
            undefined,
            undefined,
            undefined,
            reason?.stack
        );
    });

    console.log('[DEVERSE Preload] Error handlers installed');
}

// ============================================================================
// Highlight Overlay Functions
// ============================================================================

/**
 * Create the highlight overlay element if it doesn't exist.
 */
function getOrCreateHighlightOverlay(): HTMLDivElement {
    if (highlightOverlay && document.body.contains(highlightOverlay)) {
        return highlightOverlay;
    }

    highlightOverlay = document.createElement('div');
    highlightOverlay.id = 'deverse-highlight-overlay';
    highlightOverlay.setAttribute('data-deverse-editor', 'true');

    Object.assign(highlightOverlay.style, {
        position: 'fixed',
        pointerEvents: 'none',
        zIndex: '999999',
        border: '2px solid #3b82f6',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        borderRadius: '2px',
        transition: 'all 0.1s ease-out',
        display: 'none',
    });

    document.body.appendChild(highlightOverlay);
    return highlightOverlay;
}

/**
 * Highlight an element with a visual overlay.
 */
async function highlightElement(oid: string): Promise<void> {
    const element = getElement(oid);
    if (!element) {
        await clearHighlight();
        return;
    }

    const rect = element.getBoundingClientRect();
    const overlay = getOrCreateHighlightOverlay();

    Object.assign(overlay.style, {
        display: 'block',
        top: `${rect.top}px`,
        left: `${rect.left}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
    });
}

/**
 * Remove all highlight overlays.
 */
async function clearHighlight(): Promise<void> {
    if (highlightOverlay) {
        highlightOverlay.style.display = 'none';
    }
}

/**
 * Scroll an element into view.
 */
async function scrollToElement(oid: string): Promise<void> {
    const element = getElement(oid);
    if (element) {
        element.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
            inline: 'center',
        });
    }
}

/**
 * Get the current text selection if any.
 */
async function getSelection(): Promise<{ oid: string; text: string } | null> {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.anchorNode) {
        return null;
    }

    const anchorElement = selection.anchorNode.parentElement;
    if (!anchorElement) {
        return null;
    }

    // Find closest element with OID
    let current: Element | null = anchorElement;
    while (current && current !== document.body) {
        const oid = current.getAttribute('data-dev-id');
        if (oid) {
            return {
                oid,
                text: selection.toString(),
            };
        }
        current = current.parentElement;
    }

    return null;
}

// ============================================================================
// ElementInfo Helper
// ============================================================================

/**
 * Convert DOMRect to serializable format.
 */
function serializeRect(rect: DOMRect): SerializableDOMRect {
    return {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        left: rect.left,
    };
}

/**
 * Get element info by OID for the parent editor.
 */
async function getElementByOid(oid: string): Promise<ElementInfo | null> {
    const element = getElement(oid);
    if (!element) {
        return null;
    }

    // Get data attributes
    const dataAttributes: Record<string, string> = {};
    for (const attr of element.attributes) {
        if (attr.name.startsWith('data-')) {
            dataAttributes[attr.name] = attr.value;
        }
    }

    return {
        oid,
        tagName: element.tagName.toLowerCase(),
        className: typeof element.className === 'string' ? element.className : '',
        computedStyles: getComputedStyles(oid),
        rect: serializeRect(element.getBoundingClientRect()),
        id: element.id || undefined,
        dataAttributes: Object.keys(dataAttributes).length > 0 ? dataAttributes : undefined,
    };
}

// ============================================================================
// Preload Methods (exposed to parent)
// ============================================================================

/**
 * Methods exposed to the parent editor via Penpal.
 * These can be called from the parent editor.
 */
const preloadMethods: PreloadMethods = {
    async processDom(): Promise<LayerNode[]> {
        return processDom();
    },

    getElementByOid,

    async updateStyle(oid: string, styles: Record<string, string>): Promise<void> {
        updateStyle(oid, styles);
    },

    async getComputedStyles(oid: string): Promise<Record<string, string>> {
        return getComputedStyles(oid);
    },

    async clearStyles(oid: string): Promise<void> {
        clearStyles(oid);
    },

    async updateAttribute(oid: string, name: string, value: string): Promise<void> {
        updateAttribute(oid, name, value);
    },

    highlightElement,
    clearHighlight,
    scrollToElement,
    getSelection,

    async updateTextContent(oid: string, text: string): Promise<boolean> {
        const element = getElement(oid);
        if (!element) {
            return false;
        }

        // Safety check: Do not update if element has children to prevent wiping them
        if (element.children.length > 0) {
            console.warn('[Preload] Blocked destructive text update on container:', oid);
            return false;
        }

        // Update text content directly in DOM (for preview)
        element.textContent = text;
        return true;
    },

    async batchUpdateStyles(updates: Map<string, Record<string, string>>): Promise<void> {
        batchUpdateStyles(updates);
    },

    async updateMultipleStyles(oid: string, styles: Record<string, string>): Promise<void> {
        updateMultipleStyles(oid, styles);
    },

    async softDeleteElement(oid: string): Promise<boolean> {
        return softDeleteElement(oid);
    },

    async restoreDeletedElement(oid: string): Promise<boolean> {
        return restoreDeletedElement(oid);
    },

    async setInteractMode(enabled: boolean): Promise<void> {
        setInteractMode(enabled);
    },
};

// ============================================================================
// Initialization — with retry loop and exponential backoff
// ============================================================================

/**
 * Initialize the preload script and start the connection retry loop.
 *
 * This is safe to call multiple times (e.g. after HMR). Error handlers
 * are installed only once. The connection retry loop handles transient
 * failures where the parent editor isn't ready yet.
 */
async function init(): Promise<void> {
    // Mark init as called so PONG responses include ready: true
    initCalled = true;

    // Install error handlers FIRST, before anything else (only once per page)
    if (!errorHandlersInstalled) {
        setupErrorHandlers();
        errorHandlersInstalled = true;
    }

    console.log('[DEVERSE Preload] Initializing...');

    // Reset retry state for a fresh connection sequence
    connectionAttempt = 0;
    cleanupConnection();

    // Start the retry loop
    await attemptConnection();
}

/**
 * Single connection attempt. On failure, schedules the next attempt
 * with exponential backoff. On success, wires up event listeners
 * and sends the initial DOM tree.
 */
async function attemptConnection(): Promise<void> {
    connectionAttempt++;

    if (connectionAttempt > MAX_CONNECT_RETRIES) {
        console.error(
            `[DEVERSE Preload] Giving up after ${MAX_CONNECT_RETRIES} attempts`
        );
        reportErrorToParent(
            'CONNECTION_FAILED',
            `Failed to connect after ${MAX_CONNECT_RETRIES} attempts`
        );
        return;
    }

    // Destroy any in-flight Penpal connection from a previous attempt
    if (currentConnection) {
        try { currentConnection.destroy(); } catch {}
        currentConnection = null;
    }

    try {
        // Create Penpal connection WITHOUT timeout on the child side.
        // The child waits indefinitely for the parent to connect.
        // The parent drives retries with its own 10s timeout per attempt.
        // If this page reloads (HMR), cleanup() destroys the connection
        // and a fresh init() starts on the new page.
        // Use captured parentOrigin for security when available.
        // parentOrigin is set from the first DEVERSE_PING before init() runs,
        // so it should be available by the time we reach this point.
        // Falls back to '*' only if no PING was received yet (shouldn't happen
        // in normal flow since parent pings before child connects).
        const allowedOrigins = parentOrigin !== '*' ? [parentOrigin] : ['*'];
        const messenger = new WindowMessenger({
            remoteWindow: window.parent,
            allowedOrigins,
        });

        const connection = connect<ParentMethods>({
            messenger,
            methods: preloadMethods,
            // No timeout — wait indefinitely for parent handshake
        });

        currentConnection = connection;

        parentMethods = await connection.promise as AsyncParentMethods;
        isInitialized = true;
        connectionAttempt = 0; // Reset on success
        currentConnection = null; // Connection is established, no need to track

        // Clean up old event listeners before setting up new ones (safe for re-init)
        cleanupEventListeners();
        setupEventListeners(parentMethods);

        // Ensure stylesheet + overlay are ready
        getStylesheet();
        getOrCreateHighlightOverlay();

        // Process DOM and send initial layer tree to parent
        const layerTree = processDom();
        await parentMethods.onDomProcessed(layerTree);

        // Notify parent that preload is ready
        await parentMethods.onPreloadReady();

        // Send initial window size
        await parentMethods.onWindowResized(window.innerWidth, window.innerHeight);

        console.log('[DEVERSE Preload] Connected to parent editor');

    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);

        console.warn(
            `[DEVERSE Preload] Connection attempt ${connectionAttempt}/${MAX_CONNECT_RETRIES} failed:`,
            errorMessage
        );

        isInitialized = false;
        parentMethods = null;
        currentConnection = null;

        // Calculate exponential backoff: 500ms, 1s, 2s, 4s, 5s (capped)
        const delay = Math.min(
            BASE_RETRY_DELAY_MS * Math.pow(2, connectionAttempt - 1),
            MAX_RETRY_DELAY_MS
        );

        console.log(`[DEVERSE Preload] Retrying in ${delay}ms...`);
        retryTimer = setTimeout(() => {
            retryTimer = null;
            attemptConnection();
        }, delay);
    }
}

/**
 * Destroy any in-flight Penpal connection and cancel pending retries.
 * Called between retries and on page unload.
 */
function cleanupConnection(): void {
    if (currentConnection) {
        try { currentConnection.destroy(); } catch {}
        currentConnection = null;
    }

    if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
    }
}

/**
 * Full cleanup: disconnect from parent editor and tear down everything.
 */
function cleanup(): void {
    cleanupConnection();
    cleanupEventListeners();
    removeStylesheet();

    if (highlightOverlay && highlightOverlay.parentNode) {
        highlightOverlay.parentNode.removeChild(highlightOverlay);
        highlightOverlay = null;
    }

    parentMethods = null;
    isInitialized = false;
    initCalled = false;
    connectionAttempt = 0;
    parentOrigin = '*';

    console.log('[DEVERSE Preload] Cleaned up');
}

// ============================================================================
// Auto-initialize when script loads
// ============================================================================

if (typeof window !== 'undefined') {
    // Install ping/pong listener IMMEDIATELY (before DOMContentLoaded).
    // This allows the parent editor to detect that the preload script is alive
    // even across different origins (where accessing iframe.contentWindow globals
    // would throw a SecurityError). The parent sends DEVERSE_PING, we reply with
    // DEVERSE_PONG. This works via postMessage which is cross-origin safe.
    window.addEventListener('message', (event) => {
        if (event.data?.type === 'DEVERSE_PING') {
            // Capture parent origin from the first PING for secure postMessage targeting
            if (parentOrigin === '*' && event.origin && event.origin !== 'null') {
                parentOrigin = event.origin;
            }
            // Include ready flag so parent knows init() has been called
            // and the preload is ready for Penpal handshake
            window.parent.postMessage({ type: 'DEVERSE_PONG', ready: initCalled }, parentOrigin);
        }

        if (event.data?.type === 'DEVERSE_RECONNECT') {
            // Only accept from known parent origin (or any if not yet captured)
            if (parentOrigin !== '*' && event.origin !== parentOrigin) return;

            // Parent wants a fresh Penpal handshake. Destroy the current
            // (possibly stale) connection and start a new one. This handles:
            // - HMR soft reloads where preload survives but parent reconnects
            // - Parent-side connection timeout/reset
            // - Any state where child's old Penpal won't respond to new handshake
            console.log('[DEVERSE Preload] Reconnect requested — resetting Penpal connection');
            cleanupConnection();
            isInitialized = false;
            parentMethods = null;
            connectionAttempt = 0;
            attemptConnection();
        }
    });

    // Wait for DOM to be ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        // DOM already ready, initialize immediately
        init();
    }

    // Cleanup on page unload
    window.addEventListener('beforeunload', cleanup);
}

// ============================================================================
// Exports
// ============================================================================

export { parentMethods, isInitialized, cleanup, expandNode, invalidateStyleCache, clearStyleCache };
export type { PreloadMethods, ParentMethods };
