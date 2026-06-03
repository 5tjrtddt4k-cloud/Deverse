import type { ParentMethods } from '@/types/preload';

// ============================================================================
// Types
// ============================================================================

/**
 * Mapped type for async parent methods (Penpal wraps them in promises).
 * Duplicated from events.ts to avoid circular dependency.
 */
type AsyncParentMethods = {
    [K in keyof ParentMethods]: ParentMethods[K] extends (...args: infer A) => infer R
    ? (...args: A) => Promise<R>
    : never;
};

/** Layout mode for drop targeting */
export type LayoutMode = 'row' | 'column' | 'grid' | 'block';

/** Extended drop info with layout awareness */
export interface DropTargetInfo {
    parentOid: string;
    index: number;
    layoutMode: LayoutMode;
    /** For absolute elements: position relative to parent */
    relativePosition?: { x: number; y: number };
    /** Indicates if the dragged element is position:absolute */
    isAbsolute?: boolean;
}

// ============================================================================
// Module State
// ============================================================================

let isDragging = false;
let dragOid: string | null = null;
let ghostElement: HTMLElement | null = null;
let originalRect: DOMRect | null = null;
let offsetX = 0;
let offsetY = 0;

// Visual feedback state
let highlightedParent: HTMLElement | null = null;
let insertionIndicator: HTMLElement | null = null;

/** Parent methods reference */
let parentMethods: AsyncParentMethods | null = null;

/** Is shift key held (disables snap) */
let shiftHeld = false;

/** Grid snap size in pixels */
const GRID_SNAP_SIZE = 10;

/** Whether cleanup listeners are installed */
let cleanupListenersInstalled = false;

export function setParentMethods(methods: AsyncParentMethods) {
    parentMethods = methods;
}

/**
 * Install global cleanup listeners for edge cases where endDrag() never fires
 * (tab switch, iframe navigation, window blur, etc.)
 */
export function installDragCleanupListeners(): void {
    if (cleanupListenersInstalled) return;
    cleanupListenersInstalled = true;

    window.addEventListener('blur', () => {
        if (isDragging) cancelDrag();
    });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden && isDragging) cancelDrag();
    });

    window.addEventListener('beforeunload', () => {
        if (isDragging) cleanup();
    });
}

/** Track shift key state for snap-to-grid toggle */
export function setShiftHeld(held: boolean) {
    shiftHeld = held;
}

// ============================================================================
// Layout Detection Utilities
// ============================================================================

/**
 * Detect the layout mode of a parent container.
 * This determines how children are arranged and how insertion indicators should appear.
 */
export function getLayoutMode(element: HTMLElement): LayoutMode {
    const style = getComputedStyle(element);
    const display = style.display;

    if (display === 'grid' || display === 'inline-grid') {
        return 'grid';
    }

    if (display === 'flex' || display === 'inline-flex') {
        const direction = style.flexDirection;
        if (direction === 'row' || direction === 'row-reverse') {
            return 'row';
        }
        return 'column';
    }

    return 'block';
}

/**
 * Check if an element has absolute or fixed positioning.
 */
export function isAbsolutePositioned(element: HTMLElement): boolean {
    const position = getComputedStyle(element).position;
    return position === 'absolute' || position === 'fixed';
}

/**
 * Snap a value to the nearest grid increment.
 * Returns the original value if shift is held.
 */
export function snapToGrid(value: number, gridSize: number = GRID_SNAP_SIZE): number {
    if (shiftHeld) return value;
    return Math.round(value / gridSize) * gridSize;
}

// ============================================================================
// Visual Feedback Functions
// ============================================================================

/** Coordinate tooltip element */
let coordinateTooltip: HTMLElement | null = null;

/**
 * Highlight drop target parent and show insertion indicator.
 * Now layout-aware: shows vertical indicators for flex-row, horizontal for flex-column/block.
 */
function highlightDropZone(dropInfo: DropTargetInfo | null): void {
    // Clear previous highlight
    if (highlightedParent) {
        highlightedParent.style.outline = '';
        highlightedParent.removeAttribute('data-deverse-drop-target');
        highlightedParent = null;
    }

    // Remove old indicator
    if (insertionIndicator) {
        insertionIndicator.remove();
        insertionIndicator = null;
    }

    // Remove old coordinate tooltip
    if (coordinateTooltip) {
        coordinateTooltip.remove();
        coordinateTooltip = null;
    }

    if (!dropInfo) {
        return;
    }

    const { parentOid, index, layoutMode, relativePosition, isAbsolute } = dropInfo;

    // Highlight new parent
    const parent = document.querySelector(`[data-dev-id="${parentOid}"]`) as HTMLElement;
    if (!parent) return;

    parent.style.outline = '2px dashed #3b82f6';
    parent.setAttribute('data-deverse-drop-target', 'true');
    highlightedParent = parent;

    // Handle absolute positioning mode - show crosshairs and coordinates
    if (isAbsolute && relativePosition) {
        const parentRect = parent.getBoundingClientRect();

        // Create crosshair indicators
        insertionIndicator = document.createElement('div');
        insertionIndicator.setAttribute('data-deverse-insert-indicator', 'true');
        insertionIndicator.innerHTML = `
            <div style="position:absolute;width:100%;height:1px;background:#3b82f6;top:50%;left:0;"></div>
            <div style="position:absolute;width:1px;height:100%;background:#3b82f6;top:0;left:50%;"></div>
        `;
        insertionIndicator.style.cssText = `
            position: fixed;
            width: 20px;
            height: 20px;
            pointer-events: none;
            z-index: 99998;
            left: ${parentRect.left + relativePosition.x - 10}px;
            top: ${parentRect.top + relativePosition.y - 10}px;
        `;
        document.body.appendChild(insertionIndicator);

        // Create coordinate tooltip
        coordinateTooltip = document.createElement('div');
        coordinateTooltip.setAttribute('data-deverse-coord-tooltip', 'true');
        coordinateTooltip.style.cssText = `
            position: fixed;
            background: #1f2937;
            color: white;
            padding: 4px 8px;
            border-radius: 4px;
            font-size: 11px;
            font-family: monospace;
            pointer-events: none;
            z-index: 99999;
            white-space: nowrap;
            left: ${parentRect.left + relativePosition.x + 15}px;
            top: ${parentRect.top + relativePosition.y - 25}px;
        `;
        coordinateTooltip.textContent = `X: ${relativePosition.x}px  Y: ${relativePosition.y}px`;
        document.body.appendChild(coordinateTooltip);

        return;
    }

    // Create insertion indicator based on layout mode
    insertionIndicator = document.createElement('div');
    insertionIndicator.setAttribute('data-deverse-insert-indicator', 'true');

    const isHorizontal = layoutMode === 'row';

    // Base styles differ based on orientation
    insertionIndicator.style.cssText = isHorizontal
        ? `position: fixed; width: 2px; background: #3b82f6; pointer-events: none; z-index: 99998; transition: all 0.1s ease;`
        : `position: fixed; height: 2px; background: #3b82f6; pointer-events: none; z-index: 99998; transition: all 0.1s ease;`;

    // Position indicator at insertion point
    const children = Array.from(parent.children).filter(
        c => c.hasAttribute('data-dev-id') && c.getAttribute('data-dev-id') !== dragOid
    );

    if (children.length === 0) {
        // Empty parent - show at start
        const parentRect = parent.getBoundingClientRect();
        if (isHorizontal) {
            insertionIndicator.style.left = `${parentRect.left + 10}px`;
            insertionIndicator.style.top = `${parentRect.top + 10}px`;
            insertionIndicator.style.height = `${Math.max(20, parentRect.height - 20)}px`;
        } else {
            insertionIndicator.style.left = `${parentRect.left + 10}px`;
            insertionIndicator.style.top = `${parentRect.top + 10}px`;
            insertionIndicator.style.width = `${Math.max(20, parentRect.width - 20)}px`;
        }
    } else if (index >= children.length) {
        // After last child
        const lastChild = children[children.length - 1];
        const rect = lastChild.getBoundingClientRect();
        if (isHorizontal) {
            insertionIndicator.style.left = `${rect.right + 2}px`;
            insertionIndicator.style.top = `${rect.top}px`;
            insertionIndicator.style.height = `${rect.height}px`;
        } else {
            insertionIndicator.style.left = `${rect.left}px`;
            insertionIndicator.style.top = `${rect.bottom + 2}px`;
            insertionIndicator.style.width = `${rect.width}px`;
        }
    } else {
        // Before specific child
        const child = children[index];
        const rect = child.getBoundingClientRect();
        if (isHorizontal) {
            insertionIndicator.style.left = `${rect.left - 2}px`;
            insertionIndicator.style.top = `${rect.top}px`;
            insertionIndicator.style.height = `${rect.height}px`;
        } else {
            insertionIndicator.style.left = `${rect.left}px`;
            insertionIndicator.style.top = `${rect.top - 2}px`;
            insertionIndicator.style.width = `${rect.width}px`;
        }
    }

    document.body.appendChild(insertionIndicator);
}

// ============================================================================
// Drag Functions
// ============================================================================

/**
 * Start dragging an element
 */
export function startDrag(oid: string, clientX: number, clientY: number): boolean {
    const element = document.querySelector(`[data-dev-id="${oid}"]`) as HTMLElement;
    if (!element) return false;

    isDragging = true;
    dragOid = oid;
    originalRect = element.getBoundingClientRect();

    // Calculate offset from click point to element top-left
    offsetX = clientX - originalRect.left;
    offsetY = clientY - originalRect.top;

    // Mark original element
    element.setAttribute('data-deverse-dragging', 'true');
    element.style.opacity = '0.5';

    // Create ghost element
    ghostElement = element.cloneNode(true) as HTMLElement;
    ghostElement.removeAttribute('data-dev-id'); // Don't confuse with original
    ghostElement.setAttribute('data-deverse-ghost', 'true');

    // Set ghost styles
    Object.assign(ghostElement.style, {
        position: 'fixed',
        top: `${originalRect.top}px`,
        left: `${originalRect.left}px`,
        width: `${originalRect.width}px`,
        height: `${originalRect.height}px`,
        opacity: '0.8',
        pointerEvents: 'none',
        zIndex: '99999',
        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
        transform: 'scale(1.02)',
        transition: 'transform 0.1s ease',
        margin: '0', // Reset margins to avoid offsets
        boxSizing: 'border-box'
    });

    document.body.appendChild(ghostElement);

    // Notify parent
    if (parentMethods && parentMethods.onDragStart) {
        parentMethods.onDragStart(oid);
    }

    console.log('[Preload Drag] Started:', oid);
    return true;
}

/**
 * Update ghost position during drag
 */
export function updateDragPosition(clientX: number, clientY: number): void {
    if (!isDragging || !ghostElement) return;

    ghostElement.style.left = `${clientX - offsetX}px`;
    ghostElement.style.top = `${clientY - offsetY}px`;

    // Find potential drop target
    const dropInfo = findDropTarget(clientX, clientY);

    // Update visual feedback
    highlightDropZone(dropInfo ?? null);

    // Notify parent of drop target change
    if (parentMethods && parentMethods.onDragMove) {
        parentMethods.onDragMove(clientX, clientY, dropInfo);
    }
}

/**
 * Find valid drop target at position.
 * Now layout-aware: uses X-axis for flex-row, Y-axis for flex-column/block.
 * Also handles absolute positioned elements with coordinate-based placement.
 */
function findDropTarget(x: number, y: number): DropTargetInfo | null {
    // Get element under cursor (excluding ghost)
    // Note: ghostElement has pointer-events: none, so elementFromPoint executes correctly
    const elementUnder = document.elementFromPoint(x, y);

    if (!elementUnder) return null;

    // Find nearest parent with data-dev-id (valid drop container)
    let parent = elementUnder.closest('[data-dev-id]') as HTMLElement;

    // Don't drop into self or original element
    if (!parent || parent.getAttribute('data-dev-id') === dragOid) {
        parent = parent?.parentElement?.closest('[data-dev-id]') as HTMLElement;
    }

    if (!parent) return null;

    const parentOid = parent.getAttribute('data-dev-id')!;
    const layoutMode = getLayoutMode(parent);

    // Check if the dragged element is absolute/fixed positioned
    const draggedElement = dragOid ? document.querySelector(`[data-dev-id="${dragOid}"]`) as HTMLElement : null;
    const isAbsolute = draggedElement ? isAbsolutePositioned(draggedElement) : false;

    // For absolute elements, calculate position relative to parent
    if (isAbsolute) {
        const parentRect = parent.getBoundingClientRect();
        const relativeX = snapToGrid(x - parentRect.left);
        const relativeY = snapToGrid(y - parentRect.top);

        return {
            parentOid,
            index: -1, // Not applicable for absolute positioning
            layoutMode,
            isAbsolute: true,
            relativePosition: { x: relativeX, y: relativeY }
        };
    }

    // Calculate insertion index by comparing with siblings
    const children = Array.from(parent.children).filter(
        c => c.hasAttribute('data-dev-id') && c.getAttribute('data-dev-id') !== dragOid
    );

    let index = children.length; // Default: end

    if (layoutMode === 'row') {
        // Horizontal layout - compare X axis
        for (let i = 0; i < children.length; i++) {
            const rect = children[i].getBoundingClientRect();
            const midX = rect.left + rect.width / 2;
            if (x < midX) {
                index = i;
                break;
            }
        }
    } else {
        // Vertical layout (column, block, grid) - compare Y axis
        for (let i = 0; i < children.length; i++) {
            const rect = children[i].getBoundingClientRect();
            const midY = rect.top + rect.height / 2;
            if (y < midY) {
                index = i;
                break;
            }
        }
    }

    return { parentOid, index, layoutMode };
}

/**
 * Cancel drag operation
 */
export function cancelDrag(): void {
    cleanup();
    if (parentMethods && parentMethods.onDragEnd) {
        parentMethods.onDragEnd(null);
    }
}

/**
 * Clean up drag state
 */
function cleanup(): void {
    // Clear drop zone highlight
    highlightDropZone(null);

    // Remove ghost
    if (ghostElement) {
        ghostElement.remove();
        ghostElement = null;
    }

    // Restore original element
    if (dragOid) {
        const element = document.querySelector(`[data-dev-id="${dragOid}"]`);
        if (element) {
            element.removeAttribute('data-deverse-dragging');
            (element as HTMLElement).style.opacity = '';
        }
    }

    isDragging = false;
    dragOid = null;
    originalRect = null;
}

/**
 * Check if currently dragging
 */
export function getIsDragging(): boolean {
    return isDragging;
}

export function getDragOid(): string | null {
    return dragOid;
}

/**
 * End drag (called by events module)
 */
export function endDrag(clientX: number, clientY: number): { parentOid: string; index: number } | null {
    if (!isDragging) return null;

    const dropInfo = findDropTarget(clientX, clientY);
    cleanup(); // This also clears highlights

    if (dropInfo) {
        console.log('[Preload Drag] Ended at:', dropInfo);
        if (parentMethods && parentMethods.onDragEnd) {
            parentMethods.onDragEnd(dropInfo);
        }
    } else {
        if (parentMethods && parentMethods.onDragEnd) {
            parentMethods.onDragEnd(null);
        }
    }

    return dropInfo;
}
