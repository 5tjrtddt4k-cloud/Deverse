/**
 * DOM Processing Module for Preload Script
 * 
 * This module runs INSIDE the user's iframe (their Next.js app).
 * It provides functions to:
 * - Walk the DOM tree and build LayerNode hierarchy
 * - Find elements by their data-dev-id attribute (OID)
 * - Assign runtime unique IDs for DOM tracking
 * 
 * Key identifier: data-dev-id attribute links each DOM element to source code
 */

import type { LayerNode, SerializableDOMRect } from '@/types/preload';

// ============================================================================
// Constants
// ============================================================================

/** Attribute name for source code mapping */
const OID_ATTRIBUTE = 'data-dev-id';

/** Attribute name for runtime DOM tracking */
const DOM_ID_ATTRIBUTE = 'data-deverse-dom-id';

/** Maximum depth to traverse the DOM tree */
const MAX_DEPTH = 50;

/** Pixels outside viewport to include in processing */
const VIEWPORT_MARGIN = 500;

/** Elements to skip during DOM traversal */
const SKIP_ELEMENTS = new Set([
    'script',
    'style',
    'link',
    'meta',
    'noscript',
    'template',
    'head',
]);

/** Counter for generating unique DOM IDs */
let domIdCounter = 0;

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Check if an element should be skipped during DOM traversal.
 */
function shouldSkipElement(element: Element): boolean {
    const tagName = element.tagName.toLowerCase();

    // Skip known non-visual elements
    if (SKIP_ELEMENTS.has(tagName)) {
        return true;
    }

    // Skip elements with display: none
    const computedStyle = window.getComputedStyle(element);
    if (computedStyle.display === 'none') {
        return true;
    }

    return false;
}

/**
 * Check if an element is visible in the viewport.
 */
function isElementVisible(element: Element): boolean {
    const computedStyle = window.getComputedStyle(element);

    // Check visibility CSS properties
    if (computedStyle.visibility === 'hidden') {
        return false;
    }

    if (computedStyle.opacity === '0') {
        return false;
    }

    // Check if element has dimensions
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
        return false;
    }

    return true;
}

/**
 * Get the React fiber for a DOM element (if any).
 */
function getFiber(element: Element): any | null {
    const keys = Object.keys(element);
    const fiberKey = keys.find(key =>
        key.startsWith('__reactFiber$') ||
        key.startsWith('__reactInternalInstance$')
    );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return fiberKey ? (element as any)[fiberKey] : null;
}

/**
 * Read React's built-in _debugSource from the fiber tree.
 *
 * In development mode, React's JSX transform (@babel/plugin-transform-react-jsx-source,
 * included in ALL standard toolchains) attaches source location to every fiber:
 *   fiber._debugSource = { fileName, lineNumber, columnNumber }
 *
 * This is a zero-plugin fallback for when the Pathfinder loader is not installed.
 * Priority in callers: data-dev-id attribute (Pathfinder) → _debugSource (React) → null.
 */
export function getDebugSource(element: Element): { fileName: string; lineNumber: number; columnNumber: number } | null {
    const fiber = getFiber(element);
    if (!fiber) return null;

    // Walk up the fiber tree to find the nearest node with _debugSource.
    // The host fiber (div, span, etc.) may not have it directly — the component
    // fiber one level up usually does.
    let current = fiber;
    while (current) {
        if (current._debugSource) {
            return current._debugSource as { fileName: string; lineNumber: number; columnNumber: number };
        }
        current = current.return;
    }
    return null;
}

/**
 * Check if an element is the ROOT DOM node of a React component.
 * Only returns true if the element's own fiber.type is a function (component),
 * NOT just because a parent component rendered it.
 */
function isReactComponent(element: Element): boolean {
    try {
        const fiber = getFiber(element);
        if (!fiber) return false;

        // Check the element's own fiber first — if fiber.type is a string
        // (e.g., "div", "span"), this is a host element, not a component root.
        // Walk up ONE level to check if the parent fiber is a function component
        // whose child is this exact element (making this the component's root DOM node).
        const parent = fiber.return;
        if (!parent) return false;

        const parentType = parent.type;

        // Direct function component parent
        if (typeof parentType === 'function') {
            // Only true if this fiber IS the component's first child (root element)
            return parent.child === fiber;
        }

        // forwardRef / memo wrapper
        if (typeof parentType === 'object' && parentType !== null) {
            const innerType = parentType.type || parentType.render;
            if (typeof innerType === 'function') {
                return parent.child === fiber;
            }
        }
    } catch {
        // Fiber structure varies between React versions
    }
    return false;
}

/**
 * Extract React component name from fiber if this element is a component root.
 * Only checks the immediate parent fiber — does NOT walk up the tree,
 * which would incorrectly label inner elements with ancestor component names.
 */
function getComponentName(element: Element): string | undefined {
    try {
        const fiber = getFiber(element);
        if (!fiber) return undefined;

        // Check immediate parent fiber for component type
        const parent = fiber.return;
        if (!parent) return undefined;

        const type = parent.type;

        if (typeof type === 'function') {
            return type.displayName || type.name || undefined;
        }

        if (typeof type === 'object' && type !== null) {
            const innerType = type.type || type.render;
            if (typeof innerType === 'function') {
                return innerType.displayName || innerType.name || undefined;
            }
        }
    } catch {
        // Silently fail - fiber structure may vary between React versions
    }

    return undefined;
}

/**
 * Get direct text content of an element (not including children).
 * Returns first 100 characters.
 */
function getDirectTextContent(element: Element): string {
    let text = '';

    for (const node of element.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
            const nodeText = node.textContent?.trim() || '';
            if (nodeText) {
                text += (text ? ' ' : '') + nodeText;
            }
        }
    }

    // Trim to 100 characters
    if (text.length > 100) {
        return text.substring(0, 100) + '…';
    }

    return text;
}

/**
 * Convert a DOMRect to a serializable object that can cross iframe boundary.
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
 * Get class name string from an element, handling SVGAnimatedString.
 */
function getClassName(element: Element): string {
    const className = element.className;

    // Handle SVG elements which have className as SVGAnimatedString
    if (typeof className === 'object' && 'baseVal' in className) {
        return (className as SVGAnimatedString).baseVal || '';
    }

    return typeof className === 'string' ? className : '';
}

// ============================================================================
// Public API Functions
// ============================================================================

/**
 * Get or assign a runtime DOM ID to an element.
 * This ensures every element can be uniquely identified during the session.
 */
export function getOrAssignDomId(element: Element): string {
    const existingId = element.getAttribute(DOM_ID_ATTRIBUTE);

    if (existingId) {
        return existingId;
    }

    const newId = `deverse-${++domIdCounter}`;
    element.setAttribute(DOM_ID_ATTRIBUTE, newId);

    return newId;
}

/**
 * Get an element by its OID (data-dev-id attribute).
 */
export function getElementByOid(oid: string): Element | null {
    // Use CSS.escape to prevent selector injection via crafted OID values
    const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(oid)
        : oid.replace(/[\\"';\n\r{}()[\]]/g, '\\$&');

    // First try to find by data-dev-id
    const byOid = document.querySelector(`[${OID_ATTRIBUTE}="${escaped}"]`);
    if (byOid) {
        return byOid;
    }

    // Fall back to finding by runtime DOM ID
    return document.querySelector(`[${DOM_ID_ATTRIBUTE}="${escaped}"]`);
}

/**
 * Get an element by its runtime DOM ID.
 */
export function getElementByDomId(domId: string): Element | null {
    const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(domId)
        : domId.replace(/[\\"';\n\r{}()[\]]/g, '\\$&');
    return document.querySelector(`[${DOM_ID_ATTRIBUTE}="${escaped}"]`);
}

/**
 * Check if an element is within or near the viewport.
 */
function isInViewport(rect: DOMRect): boolean {
    const viewport = {
        top: -VIEWPORT_MARGIN,
        bottom: window.innerHeight + VIEWPORT_MARGIN,
        left: -VIEWPORT_MARGIN,
        right: window.innerWidth + VIEWPORT_MARGIN,
    };

    return !(
        rect.bottom < viewport.top ||
        rect.top > viewport.bottom ||
        rect.right < viewport.left ||
        rect.left > viewport.right
    );
}

/**
 * Process an element and create a LayerNode with its children.
 * @param element - The DOM element to process
 * @param parentOid - The OID of the parent node
 * @param depth - Current depth in the tree (for limiting traversal)
 */
function processElement(
    element: Element,
    parentOid: string | null,
    depth: number = 0
): LayerNode | null {
    // Skip non-visual elements
    if (shouldSkipElement(element)) {
        return null;
    }

    // Skip if too deep
    if (depth > MAX_DEPTH) {
        return null;
    }

    // Get bounding rect for visibility checks
    const rect = element.getBoundingClientRect();

    // Skip elements with no dimensions
    if (rect.width === 0 && rect.height === 0) {
        return null;
    }

    // Get or assign identifiers
    const domId = getOrAssignDomId(element);
    const oid = element.getAttribute(OID_ATTRIBUTE) || domId;

    // Viewport culling: for elements deeper than level 3, check if in viewport
    if (depth > 3 && !isInViewport(rect)) {
        // Return placeholder node for off-screen elements
        return {
            oid,
            domId,
            tagName: element.tagName.toLowerCase(),
            className: getClassName(element),
            textContent: '',
            isVisible: false,
            isComponent: false,
            rect: serializeRect(rect),
            children: [], // Don't traverse children of off-screen elements
            parent: parentOid,
            _needsExpand: true, // Flag for lazy loading
        };
    }

    // Build the LayerNode
    const node: LayerNode = {
        oid,
        domId,
        tagName: element.tagName.toLowerCase(),
        className: getClassName(element),
        textContent: getDirectTextContent(element),
        isVisible: isElementVisible(element),
        isComponent: isReactComponent(element),
        componentName: isReactComponent(element) ? getComponentName(element) : undefined,
        rect: serializeRect(rect),
        children: [],
        parent: parentOid,
    };

    // Process child elements recursively with incremented depth
    for (const child of element.children) {
        const childNode = processElement(child, oid, depth + 1);
        if (childNode) {
            node.children.push(childNode);
        }
    }

    return node;
}

/**
 * Process the entire DOM and return a tree of LayerNodes.
 * Starts from document.body and recursively processes all visible elements.
 * @param maxDepth - Optional maximum depth to traverse (default: MAX_DEPTH)
 */
export function processDom(maxDepth: number = MAX_DEPTH): LayerNode[] {
    const result: LayerNode[] = [];

    if (!document.body) {
        console.warn('[Deverse Preload] document.body not available');
        return result;
    }

    // Process all direct children of body with depth tracking
    for (const child of document.body.children) {
        const node = processElement(child, null, 0);
        if (node) {
            result.push(node);
        }
    }

    return result;
}

/**
 * Lazy expand a collapsed node by its OID.
 * Used to load children of viewport-culled elements when they come into view.
 * @param oid - The data-dev-id of the element to expand
 * @param expandDepth - How many more levels to expand (default: 10)
 */
export function expandNode(oid: string, expandDepth: number = 10): LayerNode | null {
    const element = document.querySelector(`[${OID_ATTRIBUTE}="${oid}"]`);
    if (!element) return null;

    // Get parent OID if available
    const parent = element.parentElement;
    const parentOid = parent?.getAttribute(OID_ATTRIBUTE) || null;

    // Process with a local max depth to allow more levels
    return processElement(element, parentOid, 0);
}

/**
 * Reset the DOM ID counter. Useful for testing or when the page is reloaded.
 */
export function resetDomIdCounter(): void {
    domIdCounter = 0;
}

/**
 * Get all elements that have an OID (data-dev-id) attribute.
 */
export function getAllOidElements(): Element[] {
    return Array.from(document.querySelectorAll(`[${OID_ATTRIBUTE}]`));
}

/**
 * Get the OID from an element, or null if not present.
 */
export function getOid(element: Element): string | null {
    return element.getAttribute(OID_ATTRIBUTE);
}

/**
 * Check if an element has an OID.
 */
export function hasOid(element: Element): boolean {
    return element.hasAttribute(OID_ATTRIBUTE);
}

// ============================================================================
// Preview Functions
// ============================================================================

/**
 * Insert element HTML for preview (before code save)
 */
export function insertElementPreview(
    parentOid: string,
    html: string,
    index: number
): string | null {
    const parent = document.querySelector(`[${OID_ATTRIBUTE}="${parentOid}"]`);
    if (!parent) return null;

    // Generate temporary OID for preview
    const tempOid = 'temp-' + Math.random().toString(36).substring(2, 9);

    // Add OID to the HTML (simple string injection)
    // NOTE: This assumes the HTML starts with <Tag ... >
    const htmlWithOid = html.replace('>', ` ${OID_ATTRIBUTE}="${tempOid}">`);

    // Get child elements considering only those with OIDs (to match logic)
    const children = Array.from(parent.children).filter(
        c => c.hasAttribute(OID_ATTRIBUTE)
    );

    if (index >= children.length) {
        parent.insertAdjacentHTML('beforeend', htmlWithOid);
    } else {
        children[index].insertAdjacentHTML('beforebegin', htmlWithOid);
    }

    return tempOid;
}

/**
 * Remove preview element (if user cancels or after code save)
 */
export function removePreviewElement(tempOid: string): void {
    const element = document.querySelector(`[${OID_ATTRIBUTE}="${tempOid}"]`);
    if (element) {
        element.remove();
    }
}

/**
 * Soft delete element (hide without removing, for preview)
 */
export function softDeleteElement(oid: string): boolean {
    const element = document.querySelector(`[${OID_ATTRIBUTE}="${oid}"]`) as HTMLElement;
    if (!element) return false;

    element.setAttribute('data-deverse-deleted', 'true');
    element.style.display = 'none';

    return true;
}

/**
 * Restore soft-deleted element (for undo preview)
 */
export function restoreDeletedElement(oid: string): boolean {
    const element = document.querySelector(`[${OID_ATTRIBUTE}="${oid}"]`) as HTMLElement;
    if (!element) return false;

    element.removeAttribute('data-deverse-deleted');
    element.style.display = '';

    return true;
}

/**
 * Update a specific attribute on an element by OID.
 */
export function updateAttribute(oid: string, name: string, value: string): void {
    const element = getElementByOid(oid);
    if (!element) return;

    // special handling for className property if preferred, but setAttribute 'class' works
    if (name === 'className') {
        element.setAttribute('class', value);
    } else {
        element.setAttribute(name, value);
    }
}
