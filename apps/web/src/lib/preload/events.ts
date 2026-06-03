/**
 * Events Module for Preload Script
 * 
 * This module runs INSIDE the user's iframe (their Next.js app).
 * It sets up event listeners to capture user interactions and
 * forward them to the parent DEVERSE editor via Penpal.
 * 
 * Events captured:
 * - Click events on elements with data-dev-id
 * - Hover events for element highlighting
 * - Window resize for responsive preview
 * - DOM mutations for live updates
 * - Drag events for reordering elements
 */

import type { ParentMethods, MouseEventInfo, KeyboardEventInfo } from '@/types/preload';
import { processDom, getOid, hasOid, getOrAssignDomId, getDebugSource } from './dom';
import {
    startDrag,
    updateDragPosition,
    endDrag,
    getIsDragging,
    setParentMethods,
    setShiftHeld,
    installDragCleanupListeners
} from './drag';

// ============================================================================
// Types
// ============================================================================

/**
 * AsyncMethodReturns transforms a sync interface into async versions.
 * Penpal wraps all methods in Promises.
 */
export type AsyncParentMethods = {
    [K in keyof ParentMethods]: ParentMethods[K] extends (...args: infer A) => infer R
    ? (...args: A) => Promise<R>
    : never;
};

// ============================================================================
// Module State
// ============================================================================

/** Reference to the parent methods for sending events */
let parentMethods: AsyncParentMethods | null = null;

/** Currently hovered element OID */
let hoveredOid: string | null = null;

/** Whether interact mode is active (all event interception disabled) */
let interactMode = false;

/** Stored wheel handler reference for cleanup */
let wheelHandler: ((e: WheelEvent) => void) | null = null;

/** MutationObserver instance for DOM changes */
let mutationObserver: MutationObserver | null = null;

/** Debounce timer for mutation handling */
let mutationDebounceTimer: ReturnType<typeof setTimeout> | null = null;

/** Debounce delay in ms for DOM mutation processing (max 5 updates/second) */
const MUTATION_DEBOUNCE_MS = 200;

/** Timer for detecting drag start (hold) */
// ============================================================================
// State
// ============================================================================

let dragStartTimer: number | null = null; // Keeping this if we need it later, but unused for now
const DRAG_HOLD_MS = 150; // Unused in new logic but kept for reference

const DRAG_DISTANCE_THRESHOLD = 5;
let startX = 0;
let startY = 0;
let isPreDrag = false;

// ============================================================================
// Inline Text Editing State
// ============================================================================

/** OID of element currently being edited inline */
let textEditingOid: string | null = null;

/** Original text before editing (for cancel/undo) */
let originalText: string = '';

/** Element being edited */
let editingElement: HTMLElement | null = null;

// ============================================================================
// Helper Functions

// ============================================================================

/**
 * Find the closest ancestor with a data-dev-id attribute.
 * Falls back to assigning/using runtime DOM IDs if no OID is present.
 */
function findOidElement(element: Element | null): Element | null {
    let current = element;

    // First, try to find an element with data-dev-id
    while (current && current !== document.body) {
        if (hasOid(current)) {
            return current;
        }
        current = current.parentElement;
    }

    // Fallback: use the original element with runtime DOM ID
    // This allows selection even without source-code OIDs
    if (element && element !== document.body) {
        return element;
    }

    return null;
}

/**
 * Get the element identifier (OID or runtime DOM ID).
 *
 * Priority:
 * 1. data-dev-id attribute (injected by Pathfinder Webpack loader at build time)
 * 2. React fiber _debugSource (React dev mode, zero-plugin fallback)
 *    → produces "src/app/page.tsx:42:8" — same format as Pathfinder metadata,
 *      so ActionManager.enrichAction() can resolve the file path directly
 * 3. Runtime DOM ID (deverse-N) — selection works but edits cannot write back
 */
function getElementId(element: Element): string | null {
    // 1. Source code OID from Pathfinder loader
    const oid = getOid(element);
    if (oid) return oid;

    // 2. React fiber _debugSource (works in dev mode without the loader)
    const debug = getDebugSource(element);
    if (debug) {
        // fileName may be absolute (/workspace/src/app/page.tsx) or relative (./src/app/page.tsx)
        // Normalise to relative path matching Pathfinder metadata format
        let rel = debug.fileName
            .replace(/^\/workspace\//, '')   // strip container mount prefix
            .replace(/^\.\//, '');           // strip leading ./
        if (rel && rel.includes('/')) {
            return `${rel}:${debug.lineNumber}:${debug.columnNumber}`;
        }
    }

    // 3. Runtime DOM ID fallback (visual selection only, no edit write-back)
    return getOrAssignDomId(element);
}

/**
 * Check if element is text-editable
 */
function isTextElement(element: Element): boolean {
    const tag = element.tagName.toLowerCase();
    const textTags = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'a', 'button', 'label'];

    // Text editing is only for leaf nodes or mostly-leaf nodes
    // If an element has child ELEMENTS, it's a container/complex component.
    // Editing it via textContent would wipe those children.
    if (element.children.length > 0) return false;

    if (textTags.includes(tag)) return true;

    // Check if element has direct text content (not just child elements)
    const hasDirectText = Array.from(element.childNodes).some(
        node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()
    );

    return hasDirectText;
}



/**
 * Get direct text content of an element
 */
function getDirectTextContent(element: Element): string {
    return Array.from(element.childNodes)
        .filter(node => node.nodeType === Node.TEXT_NODE)
        .map(node => node.textContent)
        .join('')
        .trim();
}

/**
 * Create MouseEventInfo from a native mouse event.
 */
function createMouseEventInfo(event: MouseEvent): MouseEventInfo {
    return {
        x: event.clientX,
        y: event.clientY,
        ctrlKey: event.ctrlKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
    };
}

// ============================================================================
// Event Handlers
// ============================================================================


/**
 * Start inline text editing on an element.
 * Uses contentEditable for native editing experience.
 */
function startInlineTextEdit(element: HTMLElement): void {
    const oid = getElementId(element);
    if (!oid) return;

    // Store state for save/cancel
    textEditingOid = oid;
    originalText = element.textContent || '';
    editingElement = element;

    // Enable contentEditable
    element.setAttribute('contenteditable', 'true');
    element.focus();

    // Select all text for easy replacement
    const range = document.createRange();
    range.selectNodeContents(element);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);

    // Cursor and selection styles (no extra outline - selection overlay provides it)
    element.style.cursor = 'text';
    element.style.userSelect = 'text';
    element.style.outline = 'none'; // distinct fix for browser focus ring
    element.setAttribute('spellcheck', 'false'); // remove red squiggly lines

    // Add event listeners
    element.addEventListener('blur', handleInlineTextBlur);
    element.addEventListener('keydown', handleInlineTextKeydown);
    element.addEventListener('input', handleInlineTextInput);

    console.log('[DEVERSE Preload] Started inline text edit:', oid);
}

/**
 * Handle input event for real-time rect updates during inline editing.
 */
function handleInlineTextInput(): void {
    const pm = parentMethods; // Capture for closure safety
    if (!editingElement || !textEditingOid || !pm) return;

    // Helper to send update
    const sendUpdate = (el: HTMLElement, oid: string) => {
        const rect = el.getBoundingClientRect();
        pm.onElementRectUpdated(oid, {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
            left: rect.left,
        });
    };

    // Update current element
    sendUpdate(editingElement, textEditingOid);

    // Traverse up to update ancestors (e.g. for parent dashed outline)
    let current = editingElement.parentElement;
    while (current && current !== document.body) {
        if (current instanceof HTMLElement && current.dataset.devId) {
            sendUpdate(current, current.dataset.devId);
        }
        current = current.parentElement;
    }
}

/**
 * Finish inline text editing.
 * @param save - If true, save changes; if false, revert to original
 */
function finishInlineTextEdit(save: boolean): void {
    if (!editingElement || !textEditingOid) return;

    const element = editingElement;
    const oid = textEditingOid;
    const newText = element.textContent || '';

    // Clean up contentEditable
    element.removeAttribute('contenteditable');
    element.removeAttribute('spellcheck');
    element.style.cursor = '';
    element.style.userSelect = '';
    element.style.outline = '';

    // Remove event listeners
    element.removeEventListener('blur', handleInlineTextBlur);
    element.removeEventListener('keydown', handleInlineTextKeydown);
    element.removeEventListener('input', handleInlineTextInput);

    // Save or revert
    if (save && newText !== originalText && parentMethods) {
        console.log('[DEVERSE Preload] Saving text edit:', oid, originalText, '->', newText);
        parentMethods.onTextChanged(oid, originalText, newText);
    } else if (!save) {
        // Revert to original
        element.textContent = originalText;
        console.log('[DEVERSE Preload] Cancelled text edit:', oid);
    }

    // Clear state
    textEditingOid = null;
    originalText = '';
    editingElement = null;
}

/**
 * Handle blur event for inline text editing.
 */
function handleInlineTextBlur(): void {
    // Small delay to allow for intentional clicks (e.g., formatting buttons)
    setTimeout(() => {
        if (textEditingOid) {
            finishInlineTextEdit(true); // save on blur
        }
    }, 100);
}

/**
 * Handle keydown during inline text editing.
 */
function handleInlineTextKeydown(event: KeyboardEvent): void {
    // Stop propagation to prevent editor shortcuts
    event.stopPropagation();

    if (event.key === 'Enter' && !event.shiftKey) {
        // Enter = save and exit
        event.preventDefault();
        finishInlineTextEdit(true);
    } else if (event.key === 'Escape') {
        // Escape = cancel and revert
        event.preventDefault();
        finishInlineTextEdit(false);
    }
}

/**
 * Check if currently in inline text edit mode
 */
function isInlineEditing(): boolean {
    return textEditingOid !== null;
}

/**
 * Handle double-click events for inline text editing.
 */
function handleDoubleClick(event: MouseEvent): void {
    if (!parentMethods || interactMode) return;

    // If already editing, ignore
    if (isInlineEditing()) return;

    const target = event.target as Element;
    const oidElement = findOidElement(target);

    if (oidElement) {
        const oid = getElementId(oidElement);
        if (oid) {
            // Check if it's a text element before entering inline edit mode
            if (isTextElement(oidElement)) {
                event.preventDefault();
                event.stopPropagation();

                // Start inline editing directly in the iframe
                startInlineTextEdit(oidElement as HTMLElement);
                return;
            }

            // Fallback to normal double click handler if not text element
            parentMethods.onElementDoubleClicked(oid, createMouseEventInfo(event));
        }
    }
}

/**
 * Handle pointer down events to initiate potential drag.
 */
function handlePointerDown(event: PointerEvent): void {
    if (!parentMethods || interactMode) return;

    // Only left click
    if (event.button !== 0) return;

    const target = event.target as Element;
    const oidElement = findOidElement(target);

    if (oidElement) {
        const oid = getElementId(oidElement);
        if (oid) {
            isPreDrag = true;
            startX = event.clientX;
            startY = event.clientY;
        }
    }
}

/**
 * Handle pointer move events for dragging.
 */
function handlePointerMove(event: PointerEvent): void {
    // If dragging, update position
    if (getIsDragging()) {
        updateDragPosition(event.clientX, event.clientY);
        event.preventDefault();
        return;
    }

    // Check for drag start distance
    if (isPreDrag) {
        const dx = event.clientX - startX;
        const dy = event.clientY - startY;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance > DRAG_DISTANCE_THRESHOLD) {
            isPreDrag = false;

            // Find OID again (we know it exists from down)
            const target = document.elementFromPoint(startX, startY);
            const oidElement = findOidElement(target);
            if (oidElement) {
                const oid = getElementId(oidElement);
                if (oid) {
                    startDrag(oid, startX, startY);
                    // Immediately update pos to avoid jump
                    updateDragPosition(event.clientX, event.clientY);
                }
            }
        }
    }
}

/**
 * Handle pointer up events to end drag or cancel timer.
 */
function handlePointerUp(event: PointerEvent): void {
    isPreDrag = false;

    if (getIsDragging()) {
        endDrag(event.clientX, event.clientY);
        // Prevent click event if it was a drag
        event.preventDefault();
    }
}

/**
 * Handle click events on the document.
 */
function handleClick(event: MouseEvent): void {
    if (!parentMethods || interactMode) return;

    // If we were dragging, ignore the click (it's part of the drop)
    if (getIsDragging()) {
        event.preventDefault();
        event.stopPropagation();
        return;
    }

    const target = event.target as Element;
    const oidElement = findOidElement(target);

    if (oidElement) {
        const oid = getElementId(oidElement);
        if (oid) {
            // Prevent default navigation for links in edit mode
            event.preventDefault();
            event.stopPropagation();

            parentMethods.onElementClicked(oid, createMouseEventInfo(event));
        }
    }
}



/**
 * Handle mouseover events for hover highlighting.
 */
function handleMouseOver(event: MouseEvent): void {
    if (!parentMethods || getIsDragging() || interactMode) return;

    const target = event.target as Element;
    const oidElement = findOidElement(target);

    if (oidElement) {
        const oid = getElementId(oidElement);
        if (oid && oid !== hoveredOid) {
            hoveredOid = oid;
            parentMethods.onElementHovered(oid);
        }
    }
}

/**
 * Handle mouseout events to clear hover state.
 */
function handleMouseOut(event: MouseEvent): void {
    if (!parentMethods || getIsDragging() || interactMode) return;

    const relatedTarget = event.relatedTarget as Element | null;
    const relatedOidElement = findOidElement(relatedTarget);

    // Only clear if we're not moving to another tracked element
    if (!relatedOidElement && hoveredOid !== null) {
        hoveredOid = null;
        parentMethods.onElementHovered(null);
    }
}

/**
 * Handle window resize events.
 */
function handleResize(): void {
    if (!parentMethods) return;

    parentMethods.onWindowResized(window.innerWidth, window.innerHeight);
}

/**
 * Handle DOM mutations with debouncing.
 */
function handleMutations(): void {
    if (!parentMethods) return;

    // Clear existing timer
    if (mutationDebounceTimer) {
        clearTimeout(mutationDebounceTimer);
    }

    // Debounce to avoid excessive processing
    mutationDebounceTimer = setTimeout(() => {
        const layerTree = processDom();
        parentMethods?.onDomMutated(layerTree);
    }, MUTATION_DEBOUNCE_MS);
}

// ============================================================================
// Public API
// ============================================================================

/**
 * Set up all event listeners for the preload script.
 * Called after Penpal connection is established.
 * 
 * @param methods - The parent methods from Penpal connection
 */
export function setupEventListeners(methods: AsyncParentMethods): void {
    parentMethods = methods;
    setParentMethods(methods); // Provide methods to drag module
    installDragCleanupListeners(); // Install blur/visibilitychange handlers for ghost cleanup

    // Pointer events for dragging
    document.addEventListener('pointerdown', handlePointerDown, { capture: true });
    document.addEventListener('pointermove', handlePointerMove, { capture: true });
    document.addEventListener('pointerup', handlePointerUp, { capture: true });

    // Mouse events (capture phase to intercept before app handlers)
    document.addEventListener('click', handleClick, { capture: true });
    document.addEventListener('dblclick', handleDoubleClick, { capture: true });
    document.addEventListener('mouseover', handleMouseOver, { passive: true });
    document.addEventListener('mouseout', handleMouseOut, { passive: true });

    // Window resize
    window.addEventListener('resize', handleResize, { passive: true });

    // Forward wheel events to parent canvas for zoom/pan
    wheelHandler = (e: WheelEvent) => {
        if (interactMode) return; // Let app handle scroll in interact mode
        e.preventDefault();
        if (parentMethods) {
            parentMethods.onWheel(e.deltaX, e.deltaY, e.ctrlKey || e.metaKey);
        }
    };
    document.addEventListener('wheel', wheelHandler, { passive: false });

    // Keyboard events for Shift key (snap-to-grid toggle)
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Shift') {
            setShiftHeld(true);
        }
    }, { passive: true });
    document.addEventListener('keyup', (e) => {
        if (e.key === 'Shift') {
            setShiftHeld(false);
        }
    }, { passive: true });

    // DOM mutation observer
    mutationObserver = new MutationObserver(handleMutations);
    mutationObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'style', 'data-dev-id'],
    });

    console.log('[DEVERSE Preload] Event listeners set up');
}

/**
 * Remove all event listeners and clean up.
 * Called when disconnecting from the parent editor.
 */
export function cleanupEventListeners(): void {
    document.removeEventListener('pointerdown', handlePointerDown, { capture: true });
    document.removeEventListener('pointermove', handlePointerMove, { capture: true });
    document.removeEventListener('pointerup', handlePointerUp, { capture: true });

    document.removeEventListener('click', handleClick, { capture: true });
    document.removeEventListener('dblclick', handleDoubleClick, { capture: true });
    document.removeEventListener('mouseover', handleMouseOver);
    document.removeEventListener('mouseout', handleMouseOut);
    window.removeEventListener('resize', handleResize);

    if (mutationObserver) {
        mutationObserver.disconnect();
        mutationObserver = null;
    }

    if (mutationDebounceTimer) {
        clearTimeout(mutationDebounceTimer);
        mutationDebounceTimer = null;
    }

    if (dragStartTimer) {
        clearTimeout(dragStartTimer);
        dragStartTimer = null;
    }

    parentMethods = null;
    hoveredOid = null;

    console.log('[DEVERSE Preload] Event listeners cleaned up');
}

/**
 * Toggle interact mode. When enabled, the preload stops intercepting
 * clicks/hover/scroll/drag so the iframe app behaves like a normal browser.
 * Mutation observer stays active so layer tree stays fresh.
 */
export function setInteractMode(enabled: boolean): void {
    interactMode = enabled;
    console.log(`[DEVERSE Preload] Interact mode: ${enabled ? 'ON' : 'OFF'}`);
}

/**
 * Get the current parent methods reference.
 */
export function getParentMethods(): AsyncParentMethods | null {
    return parentMethods;
}
