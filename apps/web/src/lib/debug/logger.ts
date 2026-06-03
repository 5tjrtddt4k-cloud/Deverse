/**
 * Debug Logging Utility
 * 
 * Production-safe logging that only outputs in development mode.
 * All debug logs should use this module instead of console.log directly.
 * 
 * @module src/lib/debug/logger.ts
 */

/**
 * Check if we're in development mode.
 * Works in both browser and Node.js environments.
 */
const isDevelopment = (): boolean => {
    // Check for Next.js environment
    if (typeof process !== 'undefined' && process.env?.NODE_ENV) {
        return process.env.NODE_ENV === 'development';
    }
    // Browser fallback - check for localhost
    if (typeof window !== 'undefined') {
        return window.location.hostname === 'localhost' ||
            window.location.hostname === '127.0.0.1';
    }
    return false;
};

/**
 * Cache the development check result
 */
const DEV_MODE = isDevelopment();

/**
 * Prefix for all DEVERSE debug logs
 */
type LogPrefix =
    | '[EditorEngine]'
    | '[ElementsManager]'
    | '[FrameManager]'
    | '[HistoryManager]'
    | '[ActionManager]'
    | '[CodeManager]'
    | '[SandboxManager]'
    | '[ErrorManager]'
    | '[Preload]'
    | '[AI Handler]'
    | '[Penpal]'
    | '[ProjectStore]'
    | string;

/**
 * Development-only console.log wrapper.
 * Messages are only printed in development mode.
 * 
 * @param prefix - Module prefix for the log
 * @param message - Log message
 * @param args - Additional arguments to log
 * 
 * @example
 * debug('[EditorEngine]', 'Initialized for project:', projectId);
 */
export function debug(prefix: LogPrefix, message: string, ...args: unknown[]): void {
    if (DEV_MODE) {
        console.log(`${prefix} ${message}`, ...args);
    }
}

/**
 * Development-only console.warn wrapper.
 */
export function debugWarn(prefix: LogPrefix, message: string, ...args: unknown[]): void {
    if (DEV_MODE) {
        console.warn(`${prefix} ${message}`, ...args);
    }
}

/**
 * Development-only console.error wrapper.
 * Note: Critical errors should still use errorManager.report() for user visibility.
 */
export function debugError(prefix: LogPrefix, message: string, ...args: unknown[]): void {
    if (DEV_MODE) {
        console.error(`${prefix} ${message}`, ...args);
    }
}

/**
 * Colored styled log for development (browser only).
 * Useful for success/failure status messages.
 */
export function debugStyled(
    prefix: LogPrefix,
    message: string,
    style: string,
    ...args: unknown[]
): void {
    if (DEV_MODE && typeof window !== 'undefined') {
        console.log(`%c${prefix} ${message}`, style, ...args);
    } else if (DEV_MODE) {
        console.log(`${prefix} ${message}`, ...args);
    }
}

/**
 * Group related logs together (development only).
 */
export function debugGroup(label: string, fn: () => void): void {
    if (DEV_MODE) {
        console.group(label);
        fn();
        console.groupEnd();
    }
}

/**
 * Check if debug mode is enabled.
 * Useful for conditionally expensive debug operations.
 */
export function isDebugEnabled(): boolean {
    return DEV_MODE;
}

export default { debug, debugWarn, debugError, debugStyled, debugGroup, isDebugEnabled };
