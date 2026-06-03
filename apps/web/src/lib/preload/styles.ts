/**
 * Styles Module for Preload Script
 * 
 * This module runs INSIDE the user's iframe (their Next.js app).
 * It provides INSTANT visual feedback by injecting CSS rules that:
 * - Use [data-dev-id="xxx"] selectors for targeting
 * - Apply !important to override user styles temporarily
 * - Changes are visual-only until the user saves (then actual code is updated)
 */

import { getElementByOid } from './dom';

// ============================================================================
// Constants
// ============================================================================

/** ID of the injected stylesheet element */
const DEVERSE_STYLESHEET_ID = 'deverse-editor-styles';

/** CSS properties to extract when getting computed styles */
const COMPUTED_STYLE_PROPERTIES = [
    // Layout
    'display',
    'position',
    'top',
    'right',
    'bottom',
    'left',
    'zIndex',
    'float',
    'clear',

    // Flexbox
    'flexDirection',
    'flexWrap',
    'justifyContent',
    'alignItems',
    'alignContent',
    'gap',
    'rowGap',
    'columnGap',

    // Grid
    'gridTemplateColumns',
    'gridTemplateRows',
    'gridColumn',
    'gridRow',

    // Box Model
    'width',
    'height',
    'minWidth',
    'maxWidth',
    'minHeight',
    'maxHeight',
    'padding',
    'paddingTop',
    'paddingRight',
    'paddingBottom',
    'paddingLeft',
    'margin',
    'marginTop',
    'marginRight',
    'marginBottom',
    'marginLeft',
    'boxSizing',

    // Borders
    'border',
    'borderWidth',
    'borderStyle',
    'borderColor',
    'borderRadius',
    'borderTopLeftRadius',
    'borderTopRightRadius',
    'borderBottomLeftRadius',
    'borderBottomRightRadius',

    // Background
    'backgroundColor',
    'backgroundImage',
    'backgroundSize',
    'backgroundPosition',
    'backgroundRepeat',

    // Typography
    'color',
    'fontSize',
    'fontFamily',
    'fontWeight',
    'fontStyle',
    'textAlign',
    'textDecoration',
    'lineHeight',
    'letterSpacing',
    'textTransform',
    'whiteSpace',

    // Effects
    'opacity',
    'overflow',
    'overflowX',
    'overflowY',
    'boxShadow',
    'transform',
    'transition',
    'cursor',
    'visibility',
] as const;

// ============================================================================
// Module State
// ============================================================================

/** Reference to the injected style element */
let styleElement: HTMLStyleElement | null = null;

/** Map of OID → styles applied by the editor */
const styleMap = new Map<string, Record<string, string>>();

/** Cache for computed styles with TTL */
interface CachedStyle {
    styles: Record<string, string>;
    timestamp: number;
}
const styleCache = new Map<string, CachedStyle>();

/** Cache TTL in milliseconds (1 second) */
const CACHE_TTL = 1000;

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Convert camelCase to kebab-case for CSS property names.
 * e.g., "backgroundColor" → "background-color"
 */
function camelToKebab(str: string): string {
    return str.replace(/([A-Z])/g, '-$1').toLowerCase();
}

/**
 * Convert kebab-case to camelCase for JS property names.
 * e.g., "background-color" → "backgroundColor"
 */
function kebabToCamel(str: string): string {
    return str.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

/**
 * Escape special characters in OID for use in CSS selector.
 * Uses CSS.escape() when available for comprehensive escaping.
 */
function escapeOidForCss(oid: string): string {
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
        return CSS.escape(oid);
    }
    // Fallback: escape quotes, backslashes, and CSS special chars
    return oid.replace(/[\\"';\n\r{}()[\]]/g, '\\$&');
}

/** Allowed CSS property name pattern (kebab-case, vendor-prefixed) */
const CSS_PROP_RE = /^-?[a-z][a-z0-9-]*$/i;

/**
 * Sanitize a CSS property value to prevent CSS injection.
 * Strips characters that could escape the declaration or inject new rules.
 */
function sanitizeCssValue(value: string): string {
    // Remove characters that could break out of a CSS declaration:
    // semicolons (end declaration), braces (new rule), backslashes (escape sequences),
    // angle brackets (potential HTML in SVG context)
    return value.replace(/[{}<>\\]/g, '');
}

// ============================================================================
// Core Functions
// ============================================================================

/**
 * Get or create the editor stylesheet element.
 * The stylesheet is appended to document.head.
 */
export function getStylesheet(): HTMLStyleElement {
    // Return cached reference if still in DOM
    if (styleElement && document.head.contains(styleElement)) {
        return styleElement;
    }

    // Try to find existing stylesheet
    const existing = document.getElementById(DEVERSE_STYLESHEET_ID) as HTMLStyleElement | null;
    if (existing) {
        styleElement = existing;
        return styleElement;
    }

    // Create new stylesheet
    styleElement = document.createElement('style');
    styleElement.id = DEVERSE_STYLESHEET_ID;
    styleElement.setAttribute('data-deverse-editor', 'true');

    // Add base styles for editor behavior:
    // 1. Default cursor (not I-beam) when hovering text in editor mode
    // 2. Pointer events and other overrides
    styleElement.textContent = `/* Deverse Visual Editor - Temporary Styles */
/* Global cursor override: show default cursor, not text cursor */
[data-dev-id] {
    cursor: default !important;
}
/* Restore text cursor when element is being edited */
[data-dev-id][contenteditable="true"] {
    cursor: text !important;
}
`;

    document.head.appendChild(styleElement);

    return styleElement;
}

/**
 * Regenerate the entire stylesheet content from styleMap.
 * Called after any style update.
 */
function regenerateStylesheet(): void {
    const stylesheet = getStylesheet();

    // Start with base editor styles (cursor overrides)
    let css = `/* Deverse Visual Editor - Temporary Styles */
/* Global cursor override: show default cursor, not text cursor */
[data-dev-id] {
    cursor: default !important;
}
/* Restore text cursor when element is being edited */
[data-dev-id][contenteditable="true"] {
    cursor: text !important;
}
`;

    for (const [oid, styles] of styleMap) {
        const escapedOid = escapeOidForCss(oid);
        const selector = `[data-dev-id="${escapedOid}"]`;

        const declarations = Object.entries(styles)
            .filter(([prop]) => CSS_PROP_RE.test(camelToKebab(prop)))
            .map(([prop, value]) => {
                const kebabProp = camelToKebab(prop);
                const safeValue = sanitizeCssValue(value);
                return `  ${kebabProp}: ${safeValue} !important;`;
            })
            .join('\n');

        if (declarations) {
            css += `\n${selector} {\n${declarations}\n}\n`;
        }
    }

    stylesheet.textContent = css;
}

/**
 * Update styles for an element by OID.
 * Merges new styles with existing ones for this element.
 * Changes are applied instantly via CSS injection.
 * 
 * @param oid - The data-dev-id attribute value
 * @param styles - CSS properties to apply (camelCase keys)
 */
export function updateStyle(oid: string, styles: Record<string, string>): void {
    if (!oid || Object.keys(styles).length === 0) {
        return;
    }

    // Merge with existing styles for this OID
    const existingStyles = styleMap.get(oid) || {};
    const mergedStyles = { ...existingStyles, ...styles };

    styleMap.set(oid, mergedStyles);
    regenerateStylesheet();
    invalidateStyleCache(oid);
}

/**
 * Batch update multiple element styles, regenerating stylesheet only once.
 * Use this when updating multiple elements simultaneously for better performance.
 * 
 * @param updates - Map of OID → styles to apply
 * 
 * @example
 * // Update multiple elements at once
 * batchUpdateStyles(new Map([
 *   ['header', { backgroundColor: 'blue' }],
 *   ['footer', { backgroundColor: 'gray' }]
 * ]));
 */
export function batchUpdateStyles(updates: Map<string, Record<string, string>>): void {
    if (updates.size === 0) {
        return;
    }

    for (const [oid, styles] of updates) {
        if (!oid || Object.keys(styles).length === 0) {
            continue;
        }

        // Merge with existing styles for this OID
        const existingStyles = styleMap.get(oid) || {};
        const mergedStyles = { ...existingStyles, ...styles };
        styleMap.set(oid, mergedStyles);
    }

    // Single regenerate for all updates
    regenerateStylesheet();
}

/**
 * Update multiple style properties on a single element with a single stylesheet regenerate.
 * Convenience wrapper around batchUpdateStyles for single-element batch updates.
 * 
 * @param oid - The data-dev-id attribute value
 * @param styles - Multiple CSS properties to apply
 * 
 * @example
 * // Update multiple properties at once
 * updateMultipleStyles('header', {
 *   backgroundColor: 'blue',
 *   color: 'white',
 *   padding: '20px'
 * });
 */
export function updateMultipleStyles(oid: string, styles: Record<string, string>): void {
    batchUpdateStyles(new Map([[oid, styles]]));
}

/**
 * Set styles for an element (replacing all existing styles).
 * 
 * @param oid - The data-dev-id attribute value
 * @param styles - CSS properties to apply (camelCase keys)
 */
export function setStyles(oid: string, styles: Record<string, string>): void {
    if (!oid) {
        return;
    }

    if (Object.keys(styles).length === 0) {
        styleMap.delete(oid);
    } else {
        styleMap.set(oid, { ...styles });
    }

    regenerateStylesheet();
}

/**
 * Clear all styles applied by the editor for a specific element.
 * 
 * @param oid - The data-dev-id attribute value
 */
export function clearStyles(oid: string): void {
    if (styleMap.has(oid)) {
        styleMap.delete(oid);
        regenerateStylesheet();
    }
}

/**
 * Clear a specific style property from an element.
 * 
 * @param oid - The data-dev-id attribute value
 * @param property - CSS property name (camelCase)
 */
export function clearStyleProperty(oid: string, property: string): void {
    const styles = styleMap.get(oid);
    if (styles && property in styles) {
        delete styles[property];

        if (Object.keys(styles).length === 0) {
            styleMap.delete(oid);
        }

        regenerateStylesheet();
    }
}

/**
 * Clear all editor-applied styles from all elements.
 */
export function clearAllStyles(): void {
    styleMap.clear();

    const stylesheet = getStylesheet();
    stylesheet.textContent = '/* Deverse Visual Editor - Temporary Styles */\n';
}

/**
 * Get the styles currently applied by the editor for an element.
 * 
 * @param oid - The data-dev-id attribute value
 * @returns Editor-applied styles (not computed browser styles)
 */
export function getEditorStyles(oid: string): Record<string, string> {
    return { ...(styleMap.get(oid) || {}) };
}

/**
 * Get computed styles for an element with caching.
 * Returns a subset of commonly-used CSS properties.
 * Cached results are returned if within TTL to improve performance.
 * 
 * @param oid - The data-dev-id attribute value
 * @returns Computed styles with camelCase keys
 */
export function getComputedStyles(oid: string): Record<string, string> {
    // Check cache first
    const cached = styleCache.get(oid);
    const now = Date.now();

    if (cached && now - cached.timestamp < CACHE_TTL) {
        return { ...cached.styles };
    }

    const element = getElementByOid(oid);

    if (!element || !(element instanceof HTMLElement)) {
        return {};
    }

    const computedStyle = window.getComputedStyle(element);
    const result: Record<string, string> = {};

    for (const prop of COMPUTED_STYLE_PROPERTIES) {
        const value = computedStyle.getPropertyValue(camelToKebab(prop));
        if (value) {
            result[prop] = value;
        }
    }

    // Cache the result
    styleCache.set(oid, { styles: result, timestamp: now });

    return result;
}

/**
 * Invalidate cached styles for an element.
 * Call this when element styles may have changed (e.g., on hover).
 * 
 * @param oid - The data-dev-id attribute value
 */
export function invalidateStyleCache(oid: string): void {
    styleCache.delete(oid);
}

/**
 * Clear the entire style cache.
 * Useful when many elements change at once.
 */
export function clearStyleCache(): void {
    styleCache.clear();
}

/**
 * Get all computed styles for an element (not just common ones).
 * 
 * @param oid - The data-dev-id attribute value
 * @returns All computed styles with camelCase keys
 */
export function getAllComputedStyles(oid: string): Record<string, string> {
    const element = getElementByOid(oid);

    if (!element || !(element instanceof HTMLElement)) {
        return {};
    }

    const computedStyle = window.getComputedStyle(element);
    const result: Record<string, string> = {};

    for (let i = 0; i < computedStyle.length; i++) {
        const prop = computedStyle[i];
        const value = computedStyle.getPropertyValue(prop);
        if (value) {
            result[kebabToCamel(prop)] = value;
        }
    }

    return result;
}

/**
 * Get the count of elements with editor-applied styles.
 */
export function getStyledElementCount(): number {
    return styleMap.size;
}

/**
 * Check if an element has editor-applied styles.
 */
export function hasEditorStyles(oid: string): boolean {
    return styleMap.has(oid) && Object.keys(styleMap.get(oid)!).length > 0;
}

/**
 * Remove the injected stylesheet from the DOM entirely.
 * Call this when the editor disconnects.
 */
export function removeStylesheet(): void {
    if (styleElement && document.head.contains(styleElement)) {
        document.head.removeChild(styleElement);
    }
    styleElement = null;
    styleMap.clear();
}
