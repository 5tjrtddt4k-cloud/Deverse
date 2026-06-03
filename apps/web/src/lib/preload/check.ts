/**
 * Preload Script Injection Utilities
 * 
 * This module provides utilities for checking and debugging preload script
 * injection in user projects. The actual injection is handled by the backend
 * (Django workspace orchestrator), but these utilities help debug issues.
 * 
 * ============================================================================
 * PRELOAD INJECTION CONTRACT
 * ============================================================================
 * 
 * For the visual editor to work, every user project needs:
 * 
 * 1. The __deverse_preload.js file in their public/ folder
 *    - Source: DEVERSE editor's public/__deverse_preload.js
 *    - Target: {user-project}/public/__deverse_preload.js
 *    - Copied by backend during workspace setup
 * 
 * 2. A <Script> tag in their layout.tsx (App Router) or _app.tsx (Pages Router)
 *    - Must load before the app renders to capture initial DOM
 *    - Uses afterInteractive strategy for Next.js
 * 
 * ============================================================================
 * WHAT THE PRELOAD SCRIPT DOES
 * ============================================================================
 * 
 * - Establishes Penpal connection with parent DEVERSE editor
 * - Processes DOM and builds layer tree for Layers panel
 * - Captures click/hover events and forwards to editor
 * - Applies inline styles for instant visual preview
 * - Observes DOM mutations and syncs with editor
 * 
 * ============================================================================
 * BACKEND RESPONSIBILITIES (Tasks B.2 & B.3)
 * ============================================================================
 * 
 * 1. Copy public/__deverse_preload.js to user project's public/ folder
 * 2. Inject Script import and tag into layout.tsx:
 *    
 *    import Script from 'next/script';
 *    
 *    <Script src="/__deverse_preload.js" strategy="afterInteractive" />
 * 
 * 3. Handle both App Router (app/layout.tsx) and Pages Router (_app.tsx)
 * 
 * ============================================================================
 */

// ============================================================================
// Constants
// ============================================================================

/** The path where the preload script is served from */
export const PRELOAD_SCRIPT_PATH = '/__deverse_preload.js';

/** The global name exposed by the preload script (IIFE globalName) */
export const PRELOAD_GLOBAL_NAME = 'DeversePreload';

/** Import statement for Next.js Script component */
export const SCRIPT_IMPORT = `import Script from 'next/script';`;

/** Script tag to add to user's layout.tsx/app.tsx */
export const PRELOAD_SCRIPT_TAG = `<Script src="${PRELOAD_SCRIPT_PATH}" strategy="afterInteractive" />`;

/** Full code snippet for user's layout.tsx */
export const INJECTION_CODE_SNIPPET = `
// Add this import at the top of your layout.tsx or _app.tsx:
${SCRIPT_IMPORT}

// Add this inside your RootLayout component (App Router) or MyApp component (Pages Router):
${PRELOAD_SCRIPT_TAG}
`.trim();

// ============================================================================
// Type Definitions
// ============================================================================

export interface PreloadStatus {
    /** Whether the preload script is loaded */
    loaded: boolean;
    /** Whether we can access the iframe (same-origin check) */
    accessible: boolean;
    /** Whether Penpal connection is established */
    connected: boolean;
    /** Error message if any */
    error?: string;
    /** Global DeversePreload object if available */
    global?: unknown;
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Check if the preload script is loaded in an iframe.
 * Useful for debugging connection issues.
 * 
 * @param iframe - The iframe element to check
 * @returns Whether the preload script is loaded
 * 
 * @example
 * ```typescript
 * const loaded = checkPreloadLoaded(iframeRef.current);
 * if (!loaded) {
 *   console.warn('Preload script not loaded in iframe');
 * }
 * ```
 */
export function checkPreloadLoaded(iframe: HTMLIFrameElement): boolean {
    try {
        const iframeWindow = iframe.contentWindow as Window & {
            [key: string]: unknown;
        } | null;

        if (!iframeWindow) {
            return false;
        }

        return !!(iframeWindow[PRELOAD_GLOBAL_NAME]);
    } catch (error) {
        // Cross-origin error means we can't check
        // This happens when iframe is from different origin
        console.warn('[Preload Check] Cannot access iframe (cross-origin):', error);
        return false;
    }
}

/**
 * Get detailed preload status for debugging.
 * 
 * @param iframe - The iframe element to check
 * @returns Detailed status object
 * 
 * @example
 * ```typescript
 * const status = getPreloadStatus(iframeRef.current);
 * console.log('Preload status:', status);
 * ```
 */
export function getPreloadStatus(iframe: HTMLIFrameElement | null): PreloadStatus {
    if (!iframe) {
        return {
            loaded: false,
            accessible: false,
            connected: false,
            error: 'No iframe element provided',
        };
    }

    try {
        const iframeWindow = iframe.contentWindow as Window & {
            [key: string]: unknown;
        } | null;

        if (!iframeWindow) {
            return {
                loaded: false,
                accessible: false,
                connected: false,
                error: 'Iframe contentWindow not accessible',
            };
        }

        const global = iframeWindow[PRELOAD_GLOBAL_NAME];
        const loaded = !!global;

        // Check if parentMethods is set (indicates Penpal connection)
        const connected = loaded && !!(
            global as { parentMethods?: unknown } | undefined
        )?.parentMethods;

        return {
            loaded,
            accessible: true,
            connected,
            global,
        };
    } catch (error) {
        return {
            loaded: false,
            accessible: false,
            connected: false,
            error: `Cross-origin error: ${error instanceof Error ? error.message : String(error)}`,
        };
    }
}

/**
 * Get the URL where the preload script should be loaded from.
 * 
 * @param baseUrl - Optional base URL of the user's project
 * @returns Full URL to the preload script
 */
export function getPreloadScriptUrl(baseUrl?: string): string {
    if (baseUrl) {
        // Remove trailing slash and append preload path
        const base = baseUrl.replace(/\/$/, '');
        return `${base}${PRELOAD_SCRIPT_PATH}`;
    }
    return PRELOAD_SCRIPT_PATH;
}

/**
 * Log helpful debug information about preload status.
 * 
 * @param iframe - The iframe element to check
 * @param verbose - Whether to log detailed information
 */
export function debugPreloadStatus(
    iframe: HTMLIFrameElement | null,
    verbose = false
): void {
    const status = getPreloadStatus(iframe);

    if (status.loaded && status.connected) {
        console.log('%c[Preload] ✅ Connected', 'color: #22c55e; font-weight: bold');
        if (verbose) {
            console.log('[Preload] Status:', status);
        }
        return;
    }

    if (status.loaded && !status.connected) {
        console.warn(
            '%c[Preload] ⚠️ Loaded but not connected',
            'color: #eab308; font-weight: bold'
        );
        console.warn('[Preload] The preload script is loaded but Penpal connection not established.');
        console.warn('[Preload] Check that the parent editor is using connectToChild().');
        return;
    }

    if (!status.accessible) {
        console.error(
            '%c[Preload] ❌ Cannot access iframe',
            'color: #ef4444; font-weight: bold'
        );
        console.error('[Preload] Error:', status.error);
        console.error('[Preload] This usually means the iframe is cross-origin.');
        console.error('[Preload] Ensure the iframe and parent are on the same origin.');
        return;
    }

    console.error(
        '%c[Preload] ❌ Not loaded',
        'color: #ef4444; font-weight: bold'
    );
    console.error('[Preload] The preload script is not loaded in the iframe.');
    console.error('[Preload] Ensure the following:');
    console.error(`  1. File exists: {project}/public${PRELOAD_SCRIPT_PATH}`);
    console.error(`  2. Script tag in layout.tsx: ${PRELOAD_SCRIPT_TAG}`);
    console.error('[Preload] Backend tasks B.2 and B.3 should handle injection.');
}

/**
 * Wait for preload to be loaded with timeout.
 * Useful for waiting before attempting Penpal connection.
 * 
 * @param iframe - The iframe element to check
 * @param timeoutMs - Maximum time to wait (default: 5000ms)
 * @param pollIntervalMs - Polling interval (default: 100ms)
 * @returns Promise that resolves when preload is loaded, or rejects on timeout
 */
export async function waitForPreload(
    iframe: HTMLIFrameElement,
    timeoutMs = 5000,
    pollIntervalMs = 100
): Promise<void> {
    const startTime = Date.now();

    return new Promise((resolve, reject) => {
        const check = () => {
            if (checkPreloadLoaded(iframe)) {
                resolve();
                return;
            }

            if (Date.now() - startTime >= timeoutMs) {
                reject(new Error('Timeout waiting for preload script to load'));
                return;
            }

            setTimeout(check, pollIntervalMs);
        };

        check();
    });
}
