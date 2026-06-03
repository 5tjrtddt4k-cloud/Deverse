/**
 * Penpal Parent Connection Module
 *
 * Provides parent-side Penpal connection management for DEVERSE editor
 * to communicate with preload scripts running in user project iframes.
 *
 * Architecture:
 * - Parent (this module): DEVERSE visual editor
 * - Child (preload script): User's Next.js app in iframe
 *
 * The parent can call child methods (processDom, updateStyle, etc.)
 * The child can call parent methods (onElementClicked, onDomMutated, etc.)
 *
 * Uses instance-based FrameConnection class (not a singleton) so each
 * iframe frame can manage its own connection lifecycle independently.
 */

import { connect, WindowMessenger } from 'penpal';
import type {
    PreloadMethods,
    ParentMethods,
    ConnectionState,
    IframeConnectionConfig,
} from '../../types/preload';

// ============================================================================
// Types
// ============================================================================

export interface ConnectionContext {
    /** Current connection state */
    state: ConnectionState;
    /** Resolved child methods for calling preload functions */
    child: PreloadMethods | null;
    /** Target iframe element */
    iframe: HTMLIFrameElement | null;
    /** Error message if connection failed */
    error: string | null;
}

interface PenpalConnection {
    promise: Promise<PreloadMethods>;
    destroy: () => void;
}

type ConnectionListener = (context: ConnectionContext) => void;

// ============================================================================
// Default Config
// ============================================================================

const DEFAULT_CONFIG: Required<IframeConnectionConfig> = {
    targetOrigin: typeof window !== 'undefined' ? window.location.origin : '*',
    timeout: 10000,
    debug: process.env.NODE_ENV === 'development',
};

// ============================================================================
// FrameConnection Class
// ============================================================================

/**
 * Instance-based Penpal connection for a single iframe.
 *
 * Each frame should create its own FrameConnection instance. This avoids
 * the singleton problem where multiple frames or retry attempts clobber
 * each other's connections.
 *
 * @example
 * ```typescript
 * const conn = new FrameConnection({ targetOrigin, timeout: 10000, debug: true });
 * const preload = await conn.connect(iframe, parentMethods);
 * // ... use preload methods ...
 * conn.destroy(); // cleanup
 * ```
 */
export class FrameConnection {
    private state: ConnectionState = 'disconnected';
    private connection: PenpalConnection | null = null;
    private child: PreloadMethods | null = null;
    private iframe: HTMLIFrameElement | null = null;
    private error: string | null = null;
    private destroyed = false;
    private listeners: Set<ConnectionListener> = new Set();
    private config: Required<IframeConnectionConfig>;

    constructor(config?: Partial<IframeConnectionConfig>) {
        this.config = { ...DEFAULT_CONFIG, ...config };
    }

    // ========================================================================
    // Connection Lifecycle
    // ========================================================================

    /**
     * Connect to an iframe's preload script via Penpal.
     *
     * @param iframe - The iframe element containing the user's app with preload script
     * @param parentMethods - Methods the parent exposes to the iframe for callbacks
     * @param configOverrides - Optional per-call config overrides
     * @returns Promise resolving to PreloadMethods callable object
     * @throws Error if connection is destroyed, iframe is invalid, or Penpal fails
     */
    async connect(
        iframe: HTMLIFrameElement,
        parentMethods: ParentMethods,
        configOverrides?: Partial<IframeConnectionConfig>
    ): Promise<PreloadMethods> {
        if (this.destroyed) {
            throw new Error('FrameConnection has been destroyed. Create a new instance.');
        }

        const mergedConfig = { ...this.config, ...configOverrides };

        // Clean up any existing connection on this instance
        this.destroyConnection();

        this.log('Initiating connection to iframe...');
        this.updateState({
            state: 'connecting',
            iframe,
            error: null,
        });

        // Validate iframe
        if (!iframe || !(iframe instanceof HTMLIFrameElement)) {
            const error = 'Invalid iframe element provided';
            this.logError(error);
            this.updateState({ state: 'error', error });
            throw new Error(error);
        }

        if (!iframe.contentWindow) {
            const error = 'Iframe contentWindow is null';
            this.logError(error);
            this.updateState({ state: 'error', error });
            throw new Error(error);
        }

        // Create Penpal connection using v7 API with WindowMessenger
        const messenger = new WindowMessenger({
            remoteWindow: iframe.contentWindow,
            allowedOrigins: [mergedConfig.targetOrigin],
        });

        const connection = connect<PreloadMethods>({
            messenger,
            methods: parentMethods,
            timeout: mergedConfig.timeout,
        });

        this.connection = connection;
        this.iframe = iframe;

        try {
            // Wait for connection to establish
            const child = await connection.promise;

            // Check if we were destroyed while awaiting
            if (this.destroyed) {
                try { connection.destroy(); } catch {}
                throw new Error('FrameConnection was destroyed during handshake');
            }

            this.log('Connection established successfully');
            this.child = child;
            this.updateState({
                state: 'connected',
                child,
                error: null,
            });

            return child;
        } catch (error) {
            const errorMessage = error instanceof Error
                ? error.message
                : 'Unknown connection error';

            this.logError('Connection failed:', errorMessage);

            // CRITICAL: Destroy the failed Penpal connection to clean up
            // its postMessage listeners. Without this, leaked listeners from
            // failed attempts interfere with subsequent handshake attempts.
            if (this.connection) {
                try { this.connection.destroy(); } catch {}
            }

            this.connection = null;
            this.child = null;
            this.updateState({
                state: 'error',
                child: null,
                error: errorMessage,
            });

            throw new Error(`Penpal connection failed: ${errorMessage}`);
        }
    }

    /**
     * Destroy this connection and release all resources.
     * Safe to call multiple times. After destruction, connect() will throw.
     */
    destroy(): void {
        if (this.destroyed) return;

        this.destroyed = true;
        this.destroyConnection();
        this.listeners.clear();

        this.log('FrameConnection destroyed');
    }

    // ========================================================================
    // State Accessors
    // ========================================================================

    /** Get the resolved child (preload) methods, or null if not connected. */
    getChild(): PreloadMethods | null {
        return this.child;
    }

    /** Get the current connection state. */
    getState(): ConnectionState {
        return this.state;
    }

    /** Get a snapshot of the full connection context. */
    getContext(): Readonly<ConnectionContext> {
        return {
            state: this.state,
            child: this.child,
            iframe: this.iframe,
            error: this.error,
        };
    }

    /** Check if currently connected and child methods are available. */
    isConnected(): boolean {
        return this.state === 'connected' && this.child !== null;
    }

    /** Check if this instance has been destroyed. */
    isDestroyed(): boolean {
        return this.destroyed;
    }

    // ========================================================================
    // Subscriptions
    // ========================================================================

    /**
     * Subscribe to connection state changes.
     * @param listener - Callback receiving ConnectionContext on changes
     * @returns Unsubscribe function
     */
    subscribe(listener: ConnectionListener): () => void {
        this.listeners.add(listener);

        // Immediately call with current state
        listener(this.getContext());

        return () => {
            this.listeners.delete(listener);
        };
    }

    // ========================================================================
    // Internal Helpers
    // ========================================================================

    /** Destroy the underlying Penpal connection without marking the instance as destroyed. */
    private destroyConnection(): void {
        if (this.connection) {
            this.log('Destroying Penpal connection...');
            try {
                this.connection.destroy();
            } catch (error) {
                this.logError('Error during connection destroy:', error);
            }
            this.connection = null;
        }

        this.child = null;
        this.state = 'disconnected';
        this.error = null;
    }

    private updateState(updates: Partial<ConnectionContext>): void {
        if (updates.state !== undefined) this.state = updates.state;
        if (updates.child !== undefined) this.child = updates.child;
        if (updates.iframe !== undefined) this.iframe = updates.iframe;
        if (updates.error !== undefined) this.error = updates.error;

        this.notifyListeners();
    }

    private notifyListeners(): void {
        const context = this.getContext();
        this.listeners.forEach((listener) => {
            try {
                listener(context);
            } catch (error) {
                this.logError('Listener error:', error);
            }
        });
    }

    private log(message: string, ...args: unknown[]): void {
        if (this.config.debug) {
            console.log(`[Penpal Parent] ${message}`, ...args);
        }
    }

    private logError(message: string, ...args: unknown[]): void {
        console.error(`[Penpal Parent] ${message}`, ...args);
    }
}

// ============================================================================
// Backward-Compatible Function Exports (Deprecated)
// ============================================================================
// These use a temporary FrameConnection per call. FrameManager should use
// the FrameConnection class directly for proper lifecycle management.

/** @deprecated Use FrameConnection class directly */
let _legacyConnection: FrameConnection | null = null;

/** @deprecated Use FrameConnection class directly */
export async function connectToFrame(
    iframe: HTMLIFrameElement,
    parentMethods: ParentMethods,
    config?: Partial<IframeConnectionConfig>
): Promise<PreloadMethods> {
    // Destroy previous legacy connection
    if (_legacyConnection) {
        _legacyConnection.destroy();
    }

    _legacyConnection = new FrameConnection(config);
    return _legacyConnection.connect(iframe, parentMethods);
}

/** @deprecated Use FrameConnection.destroy() directly */
export async function disconnectFrame(): Promise<void> {
    if (_legacyConnection) {
        _legacyConnection.destroy();
        _legacyConnection = null;
    }
}

/** @deprecated Use FrameConnection.getContext() directly */
export function getConnectionContext(): Readonly<ConnectionContext> {
    if (_legacyConnection) {
        return _legacyConnection.getContext();
    }
    return { state: 'disconnected', child: null, iframe: null, error: null };
}

/** @deprecated Use FrameConnection.getChild() directly */
export function getChildMethods(): PreloadMethods | null {
    return _legacyConnection?.getChild() ?? null;
}

/** @deprecated Use FrameConnection.isConnected() directly */
export function isConnected(): boolean {
    return _legacyConnection?.isConnected() ?? false;
}
