/**
 * ErrorManager - Centralized Error Handling for DEVERSE Visual Editor
 *
 * This MobX store provides:
 * 1. A central point for all modules to report errors
 * 2. Observable error state for UI toast notifications
 * 3. Integration point for external error reporting (Sentry, LogRocket)
 *
 * @see execution_table.md Task P.3
 */

import { makeAutoObservable, runInAction } from 'mobx';

// ============================================================================
// Types
// ============================================================================

/**
 * Error severity levels for categorizing and displaying errors
 * - info: Informational messages, not critical (blue)
 * - warning: Potential issues that don't block operation (yellow)
 * - error: Errors that affect functionality (red)
 * - critical: Severe errors requiring immediate attention (dark red)
 */
export type ErrorSeverity = 'info' | 'warning' | 'error' | 'critical';

/**
 * Represents a tracked error in the editor
 */
export interface EditorError {
    /** Unique identifier for this error instance */
    id: string;
    /** Human-readable error message */
    message: string;
    /** Severity level for display and filtering */
    severity: ErrorSeverity;
    /** Optional context identifying the source module */
    context?: string;
    /** When the error occurred */
    timestamp: Date;
    /** Stack trace if available */
    stack?: string;
    /** Whether the user has dismissed this error */
    dismissed: boolean;
}

// ============================================================================
// Configuration
// ============================================================================

/** Maximum number of errors to retain in memory */
const MAX_ERRORS = 50;

/** Auto-dismiss timeout for info-level errors (ms) */
const AUTO_DISMISS_INFO_MS = 5000;

/** Auto-dismiss timeout for warning-level errors (ms) */
const AUTO_DISMISS_WARNING_MS = 8000;

/** Dedup window (ms) — identical errors within this window are dropped */
const DEDUP_WINDOW_MS = 3000;

/** Max errors per context per second — rate limit to prevent flooding */
const RATE_LIMIT_WINDOW_MS = 2000;
const RATE_LIMIT_MAX = 5;

// ============================================================================
// ErrorManager Class
// ============================================================================

/**
 * Centralized error management store
 *
 * Usage:
 * ```typescript
 * // In a manager class
 * this.engine.errorManager.report(error, 'error', 'SandboxManager');
 *
 * // In a React component (via observer)
 * const { errorManager } = useEditorEngine();
 * errorManager.activeErrors.map(err => <Toast key={err.id} error={err} />);
 * ```
 */
export class ErrorManager {
    /** Array of all tracked errors (most recent first) */
    errors: EditorError[] = [];

    /** Reference to parent engine (excluded from MobX) */
    private engine: unknown;

    /** Active auto-dismiss timers */
    private autoDismissTimers: Map<string, ReturnType<typeof setTimeout>> = new Map();

    /** Dedup: key = "context:message", value = timestamp of last report */
    private dedupMap: Map<string, number> = new Map();

    /** Rate limit: key = context, value = array of timestamps in current window */
    private rateLimitMap: Map<string, number[]> = new Map();

    constructor(engine: unknown) {
        this.engine = engine;

        makeAutoObservable(this, {
            // Don't make private properties observable
        });
    }

    // ========================================================================
    // Core Methods
    // ========================================================================

    /**
     * Report an error to the centralized system
     *
     * @param error - The error object or message string
     * @param severity - How severe this error is (default: 'error')
     * @param context - Module/component context for debugging
     */
    report(
        error: Error | string,
        severity: ErrorSeverity = 'error',
        context?: string
    ): void {
        const message = typeof error === 'string' ? error : error.message;
        const now = Date.now();

        // ── Dedup: drop identical errors within the dedup window ────────
        const dedupKey = `${context || ''}:${message}`;
        const lastSeen = this.dedupMap.get(dedupKey);
        if (lastSeen && (now - lastSeen) < DEDUP_WINDOW_MS) {
            return; // Identical error reported too recently
        }
        this.dedupMap.set(dedupKey, now);

        // ── Rate limit: drop if context is flooding ────────────────────
        const rlKey = context || '_global';
        const timestamps = this.rateLimitMap.get(rlKey) || [];
        const cutoff = now - RATE_LIMIT_WINDOW_MS;
        const recent = timestamps.filter(t => t >= cutoff);
        if (recent.length >= RATE_LIMIT_MAX) {
            // Too many errors from this context — drop silently
            if (process.env.NODE_ENV === 'development') {
                console.debug(`[ErrorManager] Rate-limited: ${rlKey} (${recent.length} in ${RATE_LIMIT_WINDOW_MS}ms)`);
            }
            return;
        }
        recent.push(now);
        this.rateLimitMap.set(rlKey, recent);

        const editorError: EditorError = {
            id: this.generateId(),
            message,
            severity,
            context,
            timestamp: new Date(),
            stack: typeof error === 'object' ? error.stack : undefined,
            dismissed: false,
        };

        runInAction(() => {
            // Add to front (most recent first)
            this.errors.unshift(editorError);

            // Trim to max size
            if (this.errors.length > MAX_ERRORS) {
                this.errors = this.errors.slice(0, MAX_ERRORS);
            }
        });

        // Console logging for development
        this.logToConsole(editorError);

        // Set up auto-dismiss if applicable
        this.setupAutoDismiss(editorError);

        // Integration point for external services
        this.reportExternal(editorError);
    }

    /**
     * Dismiss a specific error by ID
     */
    dismiss(id: string): void {
        runInAction(() => {
            const error = this.errors.find(e => e.id === id);
            if (error) {
                error.dismissed = true;
            }
        });

        // Clear auto-dismiss timer if exists
        const timer = this.autoDismissTimers.get(id);
        if (timer) {
            clearTimeout(timer);
            this.autoDismissTimers.delete(id);
        }
    }

    /**
     * Dismiss all active errors
     */
    dismissAll(): void {
        runInAction(() => {
            this.errors.forEach(e => {
                e.dismissed = true;
            });
        });

        // Clear all auto-dismiss timers
        this.autoDismissTimers.forEach(timer => clearTimeout(timer));
        this.autoDismissTimers.clear();
    }

    /**
     * Clear all errors from memory
     */
    clear(): void {
        runInAction(() => {
            this.errors = [];
        });

        // Clear all auto-dismiss timers
        this.autoDismissTimers.forEach(timer => clearTimeout(timer));
        this.autoDismissTimers.clear();
    }

    // ========================================================================
    // Computed Properties
    // ========================================================================

    /**
     * Get all errors that haven't been dismissed
     */
    get activeErrors(): EditorError[] {
        return this.errors.filter(e => !e.dismissed);
    }

    /**
     * Check if there are any error or critical level issues
     */
    get hasErrors(): boolean {
        return this.activeErrors.some(
            e => e.severity === 'error' || e.severity === 'critical'
        );
    }

    /**
     * Check if there are any active notifications to show
     */
    get hasActiveNotifications(): boolean {
        return this.activeErrors.length > 0;
    }

    /**
     * Get count of active errors by severity
     */
    get errorCounts(): Record<ErrorSeverity, number> {
        const counts: Record<ErrorSeverity, number> = {
            info: 0,
            warning: 0,
            error: 0,
            critical: 0,
        };

        this.activeErrors.forEach(e => {
            counts[e.severity]++;
        });

        return counts;
    }

    // ========================================================================
    // Private Methods
    // ========================================================================

    /**
     * Generate a unique ID for an error
     */
    private generateId(): string {
        return `err-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    }

    /**
     * Log error to console in development mode
     */
    private logToConsole(error: EditorError): void {
        if (process.env.NODE_ENV === 'development') {
            const prefix = error.context ? `[${error.context}]` : '[Editor]';
            const logFn =
                error.severity === 'info'
                    ? console.log
                    : error.severity === 'warning'
                        ? console.warn
                        : console.error;

            logFn(`${prefix} ${error.message}`, error.stack || '');
        }
    }

    /**
     * Set up auto-dismiss timer for info/warning errors
     */
    private setupAutoDismiss(error: EditorError): void {
        let timeout: number | undefined;

        if (error.severity === 'info') {
            timeout = AUTO_DISMISS_INFO_MS;
        } else if (error.severity === 'warning') {
            timeout = AUTO_DISMISS_WARNING_MS;
        }

        if (timeout) {
            const timer = setTimeout(() => {
                this.dismiss(error.id);
            }, timeout);
            this.autoDismissTimers.set(error.id, timer);
        }
    }

    /**
     * Integration point for external error reporting services
     *
     * Override or extend this method to send errors to:
     * - Sentry
     * - LogRocket
     * - Custom analytics
     */
    private reportExternal(error: EditorError): void {
        // TODO: Integrate with Sentry/LogRocket when ready
        // Example:
        // if (typeof Sentry !== 'undefined' && error.severity !== 'info') {
        //     Sentry.captureMessage(error.message, {
        //         level: error.severity,
        //         tags: { context: error.context },
        //         extra: { stack: error.stack },
        //     });
        // }
    }
}
