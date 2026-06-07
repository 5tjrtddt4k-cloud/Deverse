import { makeAutoObservable, runInAction } from 'mobx';
import type { EditorEngine } from './EditorEngine';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

/**
 * Check if we're running in a test environment
 */
const isTestEnvironment = (): boolean => {
    return typeof process !== 'undefined' && (
        process.env.NODE_ENV === 'test' ||
        process.env.BUN_ENV === 'test' ||
        // Check if running via bun test
        typeof Bun !== 'undefined'
    );
};

/**
 * SandboxManager - Manages WebSocket connection to Django for file operations
 *
 * Handles:
 * 1. Connection to /ws/files/[projectId]/
 * 2. File read/write/list operations
 * 3. Debounced writes for HMR optimization
 * 4. Reconnection and error handling
 *
 * @see visual_editor_architecture.md Section 3.7
 */
export class SandboxManager {
    public readonly engine: EditorEngine;

    private ws: WebSocket | null = null;
    private pendingRequests: Map<string, {
        resolve: (value: any) => void;
        reject: (error: Error) => void;
    }> = new Map();

    // Observable state
    status: ConnectionStatus = 'disconnected';
    projectId: string | null = null;
    error: string | null = null;

    // Test mode - bypasses auth and WebSocket for unit tests
    private testMode: boolean = false;

    // Debounce writes to avoid spamming the server/HMR
    private writeDebounceMs = 500;
    private pendingWrites: Map<string, NodeJS.Timeout> = new Map();

    // Retry configuration for reconnection
    private retryCount = 0;
    private maxRetries = 3;
    private retryDelay = 1000; // Start with 1 second
    private retryTimeout: NodeJS.Timeout | null = null;
    private connectTimeout: NodeJS.Timeout | null = null;

    // Write queue for failed writes (retry on reconnect)
    private pendingWriteQueue: Array<{ path: string; content: string }> = [];

    // File change listeners (called when backend notifies of file changes)
    private fileChangeListeners: Set<(path: string) => void> = new Set();

    constructor(engine: EditorEngine) {
        this.engine = engine;
        // Auto-detect test environment
        this.testMode = isTestEnvironment();
        makeAutoObservable(this, {
            engine: false,
            // Exclude private/internal fields from observation
            // 'ws', 'pendingRequests', 'pendingWrites' are not observable
        });
    }

    /**
     * Enable test mode - bypasses auth and WebSocket
     */
    enableTestMode(): void {
        this.testMode = true;
    }

    // ============================================================================
    // Connection Management
    // ============================================================================

    /**
     * Connect to the file WebSocket for a project
     * @param projectId - Project ID to connect to
     */
    async connect(projectId: string): Promise<void> {
        // Test mode: simulate successful connection
        if (this.testMode) {
            runInAction(() => {
                this.status = 'connected';
                this.projectId = projectId;
                this.error = null;
            });
            console.log('[SandboxManager] Test mode - simulated connection to:', projectId);
            return Promise.resolve();
        }

        // Guard: Already connected to the same project
        if (this.ws && this.projectId === projectId && this.status === 'connected') {
            console.log('[SandboxManager] Already connected to:', projectId);
            return;
        }

        // Guard: Already connecting to the same project - wait for existing connection
        if (this.projectId === projectId && this.status === 'connecting') {
            console.log('[SandboxManager] Connection already in progress for:', projectId);
            // Return a promise that resolves when connection completes
            return new Promise((resolve, reject) => {
                const checkStatus = () => {
                    if (this.status === 'connected') {
                        resolve();
                    } else if (this.status === 'error' || this.status === 'disconnected') {
                        reject(new Error(this.error || 'Connection failed'));
                    } else {
                        setTimeout(checkStatus, 100);
                    }
                };
                setTimeout(checkStatus, 100);
            });
        }

        // Disconnect existing (different project)
        this.disconnect();

        // Clear any existing timeout
        if (this.connectTimeout) {
            clearTimeout(this.connectTimeout);
            this.connectTimeout = null;
        }

        runInAction(() => {
            this.status = 'connecting';
            this.projectId = projectId;
            this.error = null;
        });

        // Fetch short-lived token for WebSocket connection FIRST (before starting timeout)
        let token: string | null = null;
        try {
            // We use the same endpoint as SSE to get a short-lived token for WS
            const response = await fetch('/api/auth/sse-token', { method: 'POST' });
            if (response.ok) {
                const data = await response.json();
                token = data.token;
            } else {
                console.error('[SandboxManager] Failed to get WS token', response.status);
            }
        } catch (e) {
            console.error('[SandboxManager] Error fetching WS token', e);
        }

        if (!token) {
            const err = 'Authentication token could not be obtained';
            runInAction(() => {
                this.status = 'error';
                this.error = err;
            });
            return Promise.reject(new Error(err));
        }

        // Set connection timeout AFTER token fetch (so timeout only measures WebSocket connection)
        this.connectTimeout = setTimeout(() => {
            if (this.status === 'connecting') {
                console.error('[SandboxManager] WebSocket connection timed out');
                this.ws?.close();
                runInAction(() => {
                    this.status = 'error';
                    this.error = 'Connection timed out';
                });
            }
        }, 15000); // 15s timeout

        return new Promise((resolve, reject) => {
            // Use env var or default to localhost, include token for auth
            const baseUrl = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080';
            // Secure: Pass token as subprotocol, not query param
            const wsUrl = `${baseUrl}/ws/files/${projectId}/`;

            try {
                // Pass ['access_token', token] as subprotocols
                const ws = new WebSocket(wsUrl, ['access_token', token]);
                this.ws = ws;

                ws.onopen = () => {
                    // Guard against stale WebSocket: if connect() was called again
                    // while this one was still connecting, this.ws now points to a
                    // newer instance. Don't update state for the stale one.
                    if (this.ws !== ws) {
                        ws.close();
                        return;
                    }

                    if (this.connectTimeout) clearTimeout(this.connectTimeout);

                    runInAction(() => {
                        this.status = 'connected';
                        this.retryCount = 0; // Reset retry count on success
                    });
                    console.log('[SandboxManager] Connected to:', projectId);

                    // Verify subprotocol negotiation
                    if (ws.protocol !== 'access_token') {
                        console.warn('[SandboxManager] Server did not accept subprotocol auth (fallback active?)');
                    } else {
                        console.log('[SandboxManager] Secure subprotocol auth accepted');
                    }

                    // Flush any pending writes from previous failed attempts
                    this.flushWriteQueue();

                    resolve();
                };

                this.ws.onclose = (event) => {
                    console.log('[SandboxManager] Disconnected', event.code, event.reason);

                    // Handle unexpected close with retry
                    if (event.code !== 1000 && this.retryCount < this.maxRetries) {
                        this.retryCount++;
                        const delay = this.retryDelay * Math.pow(2, this.retryCount - 1);
                        console.log(`[SandboxManager] Reconnecting in ${delay}ms (attempt ${this.retryCount}/${this.maxRetries})`);

                        runInAction(() => {
                            this.status = 'connecting';
                        });

                        this.retryTimeout = setTimeout(() => {
                            this.connect(projectId).catch(() => {
                                // Retry failed, will be handled by onclose again
                            });
                        }, delay);
                    } else {
                        // Normal close or max retries reached
                        runInAction(() => {
                            this.status = event.code === 1000 ? 'disconnected' : 'error';
                            if (this.retryCount >= this.maxRetries) {
                                this.error = 'Connection failed after maximum retries';
                                // Only report to errorManager after all retries failed
                                this.engine.errorManager?.report(
                                    'WebSocket connection failed after retries',
                                    'error',
                                    'SandboxManager'
                                );
                            }
                        });
                        this.retryCount = 0;
                    }
                };

                this.ws.onerror = (event) => {
                    // Don't immediately report error - wait for close event which handles retries
                    // Only set error state, let onclose handle retry logic
                    console.warn('[SandboxManager] WebSocket error event (retries may follow)');

                    // Only reject the initial promise if we never connected
                    // onclose will handle retries
                };

                this.ws.onmessage = (event) => {
                    try {
                        const data = JSON.parse(event.data);
                        this.handleMessage(data);
                    } catch (e) {
                        console.error('[SandboxManager] Failed to parse message:', e);
                    }
                };
            } catch (err) {
                runInAction(() => {
                    this.status = 'error';
                    this.error = err instanceof Error ? err.message : 'Connection failed';
                });
                reject(err);
            }
        });
    }

    /**
     * Subscribe to file change notifications from the backend.
     * Returns an unsubscribe function.
     */
    onFileChanged(listener: (path: string) => void): () => void {
        this.fileChangeListeners.add(listener);
        return () => this.fileChangeListeners.delete(listener);
    }

    /**
     * Disconnect from WebSocket
     */
    disconnect(): void {
        // Cancel any pending retry
        if (this.retryTimeout) {
            clearTimeout(this.retryTimeout);
            this.retryTimeout = null;
        }
        if (this.connectTimeout) {
            clearTimeout(this.connectTimeout);
            this.connectTimeout = null;
        }
        this.retryCount = 0;

        if (this.ws) {
            this.ws.close(1000, 'User disconnect'); // Normal close
            this.ws = null;
        }

        // Clear pending requests
        for (const [, { reject }] of this.pendingRequests) {
            reject(new Error('Connection closed'));
        }
        this.pendingRequests.clear();

        // Clear pending writes
        for (const timeout of this.pendingWrites.values()) {
            clearTimeout(timeout);
        }
        this.pendingWrites.clear();

        runInAction(() => {
            this.status = 'disconnected';
            this.projectId = null;
        });
    }

    // ============================================================================
    // Communication
    // ============================================================================

    /**
     * Send a request and wait for response
     */
    private async sendRequest(action: string, data: Record<string, any> = {}): Promise<any> {
        // Test mode: return mock responses
        if (this.testMode) {
            console.log(`[SandboxManager] Test mode - mock request: ${action}`, data);
            return this.getMockResponse(action, data);
        }

        // Wait for connection if still connecting (handles race conditions
        // where listFiles is called before onopen fires)
        if (this.status === 'connecting') {
            await this.waitForConnection(10000);
        }

        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            throw new Error('WebSocket not connected');
        }

        const requestId = crypto.randomUUID();

        return new Promise((resolve, reject) => {
            this.pendingRequests.set(requestId, { resolve, reject });

            try {
                const payload = {
                    request_id: requestId,
                    type: action,
                    data: data,
                };
                console.log('[SandboxManager] Sending WebSocket payload:', JSON.stringify(payload));
                this.ws!.send(JSON.stringify(payload));
            } catch (err) {
                this.pendingRequests.delete(requestId);
                reject(err);
            }

            // Timeout after 30 seconds
            setTimeout(() => {
                if (this.pendingRequests.has(requestId)) {
                    this.pendingRequests.delete(requestId);
                    reject(new Error('Request timeout'));
                }
            }, 30000);
        });
    }

    /**
     * Handle incoming WebSocket message
     */
    private handleMessage(data: any): void {
        const { request_id, success, type, ...rest } = data;

        // 1. Handle Request Responses
        if (request_id && this.pendingRequests.has(request_id)) {
            const { resolve, reject } = this.pendingRequests.get(request_id)!;
            this.pendingRequests.delete(request_id);

            // Check API success flag
            if (success === false || data.status === 'error') {
                reject(new Error(data.message || data.error?.message || 'Request failed'));
            } else {
                resolve(data.data || rest);
            }
            return;
        }

        // 2. Handle Broadcast Events
        if (type === 'file_changed') {
            const changedPath = data.data?.path;
            if (changedPath) {
                // Notify all file change listeners
                for (const listener of this.fileChangeListeners) {
                    try { listener(changedPath); } catch { /* ignore listener errors */ }
                }
            }
        }
    }

    // ============================================================================
    // File Operations
    // ============================================================================

    /**
     * Helper to sanitize file paths (remove leading slashes)
     */
    private sanitizePath(path: string): string {
        // Normalize path: strip leading slashes and clean double slashes.
        // The backend FileService (normalize_path) expects a relative path
        // without a leading slash — e.g. "frontend/app/page.tsx".
        if (path === '.') return path;
        return path.replace(/^\/+/, '').replace(/\/+/g, '/');
    }

    /**
     * Read a file with automatic retry on connection issues
     */
    async readFile(path: string, retries: number = 2): Promise<string | null> {
        const cleanPath = this.sanitizePath(path);

        for (let attempt = 0; attempt <= retries; attempt++) {
            try {
                // Wait for connection if not connected (brief wait for reconnection)
                if (this.status !== 'connected' && attempt > 0) {
                    console.log(`[SandboxManager] Waiting for connection before retry ${attempt}...`);
                    await this.waitForConnection(3000);
                }

                const response = await this.sendRequest('read_file', { path: cleanPath });
                // Response structure depends on backend. useFileSystem expects result itself or result.content
                return response.content ?? response;
            } catch (error) {
                const isLastAttempt = attempt === retries;
                const isConnectionError = error instanceof Error &&
                    (error.message.includes('not connected') || error.message.includes('Connection closed'));

                if (isConnectionError && !isLastAttempt) {
                    console.warn(`[SandboxManager] Read failed (attempt ${attempt + 1}/${retries + 1}), retrying:`, path);
                    await new Promise(r => setTimeout(r, 500 * (attempt + 1))); // Backoff
                    continue;
                }

                console.error('[SandboxManager] Read failed:', path, error);
                // Only report to error manager on final failure to avoid spam
                if (isLastAttempt) {
                    this.engine.errorManager?.report(
                        `Failed to read file: ${path}`,
                        'warning',
                        'SandboxManager'
                    );
                }
                return null;
            }
        }
        return null;
    }

    /**
     * Wait for WebSocket connection to be established
     */
    private waitForConnection(timeoutMs: number = 5000): Promise<void> {
        return new Promise((resolve, reject) => {
            if (this.status === 'connected') {
                resolve();
                return;
            }

            const checkInterval = 100;
            let elapsed = 0;

            const interval = setInterval(() => {
                elapsed += checkInterval;
                if (this.status === 'connected') {
                    clearInterval(interval);
                    resolve();
                } else if (elapsed >= timeoutMs) {
                    clearInterval(interval);
                    reject(new Error('Connection timeout'));
                }
            }, checkInterval);
        });
    }

    /**
     * Write a file (debounced)
     */
    async writeFile(path: string, content: string): Promise<void> {
        const cleanPath = this.sanitizePath(path);

        // Cancel pending write for this path
        const pending = this.pendingWrites.get(cleanPath);
        if (pending) {
            clearTimeout(pending);
        }

        // Schedule debounced write
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(async () => {
                this.pendingWrites.delete(cleanPath);
                try {
                    await this.sendRequest('write_file', { path: cleanPath, content });
                    console.log('[SandboxManager] Written:', cleanPath);
                    resolve();
                } catch (error) {
                    console.error('[SandboxManager] Write failed, queuing for retry:', cleanPath, error);
                    this.engine.errorManager?.report(
                        `Failed to save changes. Will retry when reconnected.`,
                        'warning',
                        'SandboxManager'
                    );
                    // Queue for retry on reconnect
                    this.pendingWriteQueue.push({ path: cleanPath, content });
                    reject(error);
                }
            }, this.writeDebounceMs);

            this.pendingWrites.set(cleanPath, timeout);
        });
    }

    /**
     * Write immediately (no debounce)
     */
    async writeFileImmediate(path: string, content: string): Promise<void> {
        const cleanPath = this.sanitizePath(path);

        // Clear any pending debounced writes to avoid overwrite race conditions
        const pending = this.pendingWrites.get(cleanPath);
        if (pending) {
            clearTimeout(pending);
            this.pendingWrites.delete(cleanPath);
        }

        try {
            await this.sendRequest('write_file', { path: cleanPath, content });
        } catch (error) {
            // Queue for retry on reconnect
            console.error('[SandboxManager] Immediate write failed, queuing:', cleanPath, error);
            this.pendingWriteQueue.push({ path: cleanPath, content });
            throw error;
        }
    }

    /**
     * Flush the write queue - retry all failed writes.
     * Called automatically on reconnection.
     */
    private async flushWriteQueue(): Promise<void> {
        if (this.pendingWriteQueue.length === 0) return;

        console.log(`[SandboxManager] Flushing ${this.pendingWriteQueue.length} queued writes`);

        // Process queue in order
        while (this.pendingWriteQueue.length > 0) {
            const item = this.pendingWriteQueue.shift()!;
            try {
                await this.sendRequest('write_file', { path: item.path, content: item.content });
                console.log('[SandboxManager] Flushed write:', item.path);
            } catch (error) {
                // Re-queue on failure and stop processing
                console.error('[SandboxManager] Flush failed, re-queuing:', item.path, error);
                this.pendingWriteQueue.unshift(item);
                break;
            }
        }
    }

    /**
     * Get count of queued writes awaiting retry.
     */
    get queuedWriteCount(): number {
        return this.pendingWriteQueue.length;
    }

    /**
     * List files in directory
     */
    async listFiles(path: string = '.'): Promise<any> {
        try {
            // Don't sanitize '.' as it might be special, but generally safe to strip leading slashes if any
            const cleanPath = path === '.' ? '.' : this.sanitizePath(path);
            const response = await this.sendRequest('list_files', { path: cleanPath });
            // console.log('[SandboxManager] listFiles response:', JSON.stringify(response, null, 2));
            // Return the full response so CodeManager can handle it
            return response;
        } catch (error) {
            console.error('[SandboxManager] List failed:', path, error);
            this.engine.errorManager?.report(
                `Failed to list files: ${path}`,
                'warning',
                'SandboxManager'
            );
            return [];
        }
    }

    // ============================================================================
    // Computed Properties
    // ============================================================================

    get isConnected(): boolean {
        return this.status === 'connected';
    }

    // ============================================================================
    // Test Helpers
    // ============================================================================

    /**
     * Get mock response for test mode
     */
    private getMockResponse(action: string, data: Record<string, any>): any {
        switch (action) {
            case 'read_file':
                return { content: '' };
            case 'write_file':
                return { success: true };
            case 'list_files':
                return { files: ['src/App.tsx', 'src/index.css'] };
            default:
                return {};
        }
    }
}
