/**
 * Safe DOM Operation Wrappers
 * 
 * Helper functions that wrap DOM operations in try/catch
 * to prevent errors from crashing the preload script.
 * 
 * @module src/lib/preload/safeOperations
 */

/**
 * Execute a function safely, returning a fallback value on error.
 * Logs the error to console for debugging.
 * 
 * @param fn - Function to execute
 * @param fallback - Fallback value to return on error
 * @param context - Optional context string for error logging
 * @returns The result of fn() or the fallback value
 */
export function safeOperation<T>(
    fn: () => T,
    fallback: T,
    context?: string
): T {
    try {
        return fn();
    } catch (error) {
        console.error(
            `[Preload] ${context ? `${context}: ` : ''}Operation failed:`,
            error
        );
        return fallback;
    }
}

/**
 * Execute an async function safely, returning a fallback value on error.
 * 
 * @param fn - Async function to execute
 * @param fallback - Fallback value to return on error
 * @param context - Optional context string for error logging
 * @returns The result of fn() or the fallback value
 */
export async function safeOperationAsync<T>(
    fn: () => Promise<T>,
    fallback: T,
    context?: string
): Promise<T> {
    try {
        return await fn();
    } catch (error) {
        console.error(
            `[Preload] ${context ? `${context}: ` : ''}Async operation failed:`,
            error
        );
        return fallback;
    }
}

/**
 * Safely get an element's bounding rect.
 * Returns null if element doesn't exist or operation fails.
 */
export function safeGetRect(selector: string): DOMRect | null {
    return safeOperation(
        () => {
            const element = document.querySelector(selector);
            return element?.getBoundingClientRect() ?? null;
        },
        null,
        `getRect(${selector})`
    );
}

/**
 * Safely get an element by OID.
 * Returns null if element doesn't exist or operation fails.
 */
export function safeGetElementByOid(oid: string): Element | null {
    return safeOperation(
        () => document.querySelector(`[data-dev-id="${oid}"]`),
        null,
        `getElementByOid(${oid})`
    );
}

/**
 * Safely get computed styles for an element.
 * Returns empty object if element doesn't exist or operation fails.
 */
export function safeGetComputedStyle(element: Element | null): CSSStyleDeclaration | null {
    if (!element) return null;

    return safeOperation(
        () => window.getComputedStyle(element),
        null,
        'getComputedStyle'
    );
}

/**
 * Safely set an attribute on an element.
 * Returns false if operation fails.
 */
export function safeSetAttribute(
    element: Element | null,
    name: string,
    value: string
): boolean {
    if (!element) return false;

    return safeOperation(
        () => {
            element.setAttribute(name, value);
            return true;
        },
        false,
        `setAttribute(${name})`
    );
}

/**
 * Safely update element style.
 * Returns false if operation fails.
 */
export function safeUpdateStyle(
    element: Element | null,
    property: string,
    value: string
): boolean {
    if (!element || !(element instanceof HTMLElement)) return false;

    return safeOperation(
        () => {
            element.style.setProperty(property, value);
            return true;
        },
        false,
        `updateStyle(${property})`
    );
}

/**
 * Safely scroll an element into view.
 * Returns false if operation fails.
 */
export function safeScrollIntoView(element: Element | null): boolean {
    if (!element) return false;

    return safeOperation(
        () => {
            element.scrollIntoView({
                behavior: 'smooth',
                block: 'center',
                inline: 'center',
            });
            return true;
        },
        false,
        'scrollIntoView'
    );
}

/**
 * Wrapper for DOM queries that might fail due to invalid selectors.
 * Returns null for invalid selectors instead of throwing.
 */
export function safeQuerySelector(selector: string): Element | null {
    return safeOperation(
        () => document.querySelector(selector),
        null,
        `querySelector(${selector})`
    );
}

/**
 * Wrapper for querySelectorAll that might fail.
 * Returns empty array for invalid selectors instead of throwing.
 */
export function safeQuerySelectorAll(selector: string): Element[] {
    return safeOperation(
        () => Array.from(document.querySelectorAll(selector)),
        [],
        `querySelectorAll(${selector})`
    );
}
