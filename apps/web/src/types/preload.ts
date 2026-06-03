/**
 * Visual Editor Preload Script Type Definitions
 * 
 * These types define the communication contract between the parent editor
 * and the iframe containing the user's Next.js application via Penpal.
 * 
 * Key identifier: data-dev-id attribute maps DOM elements to source code locations
 */

// ============================================================================
// DOM Element Representation Types
// ============================================================================

/**
 * Represents a DOM element's bounding rectangle.
 * Compatible with native DOMRect but serializable across iframe boundary.
 */
export interface SerializableDOMRect {
    x: number;
    y: number;
    width: number;
    height: number;
    top: number;
    right: number;
    bottom: number;
    left: number;
}

/** Layout mode for drop targeting */
export type LayoutMode = 'row' | 'column' | 'grid' | 'block';

/**
 * Drop target information with layout awareness.
 * Used by drag-and-drop to communicate target location.
 */
export interface DropTargetInfo {
    /** OID of the parent container */
    parentOid: string;
    /** Insertion index among siblings (-1 for absolute positioning) */
    index: number;
    /** Layout mode of the parent container */
    layoutMode: LayoutMode;
    /** For absolute elements: position relative to parent */
    relativePosition?: { x: number; y: number };
    /** Indicates if the dragged element is position:absolute */
    isAbsolute?: boolean;
}

/**
 * Represents a DOM element in the layer tree structure.
 * Used for the Layers panel to display element hierarchy.
 */
export interface LayerNode {
    /** The data-dev-id attribute value - maps to source code location */
    oid: string;

    /** Runtime unique identifier for this DOM element instance */
    domId: string;

    /** Lowercase HTML tag name (e.g., "div", "span", "button") */
    tagName: string;

    /** Combined class names from the element */
    className: string;

    /** First 100 characters of direct text content (not from children) */
    textContent: string;

    /** Whether the element is currently visible in the viewport */
    isVisible: boolean;

    /** True if this element represents a React component boundary */
    isComponent: boolean;

    /** React component name if isComponent is true (e.g., "Header", "Button") */
    componentName?: string;

    /** Element's bounding box in viewport coordinates */
    rect: SerializableDOMRect;

    /** Child layer nodes */
    children: LayerNode[];

    /** Reference to parent node (null for root elements) */
    parent?: string | null; // Using oid reference to avoid circular structure

    /** Flag indicating this node was culled and needs lazy expansion */
    _needsExpand?: boolean;
}

/**
 * Detailed information about a specific element.
 * Returned when querying for element details by oid.
 */
export interface ElementInfo {
    /** The data-dev-id attribute value */
    oid: string;

    /** Lowercase HTML tag name */
    tagName: string;

    /** Combined class names */
    className: string;

    /** All computed CSS styles for the element */
    computedStyles: Record<string, string>;

    /** Element's bounding box */
    rect: SerializableDOMRect;

    /** Element's id attribute if present */
    id?: string;

    /** Data attributes on the element */
    dataAttributes?: Record<string, string>;
}

// ============================================================================
// Event Types
// ============================================================================

/**
 * Information about a mouse event in the iframe.
 * Used for click/hover event communication.
 */
export interface MouseEventInfo {
    /** X coordinate relative to viewport */
    x: number;

    /** Y coordinate relative to viewport */
    y: number;

    /** Whether Ctrl/Cmd key was held */
    ctrlKey: boolean;

    /** Whether Shift key was held */
    shiftKey: boolean;

    /** Whether Alt key was held */
    altKey: boolean;

    /** Whether Meta key was held (Cmd on Mac) */
    metaKey: boolean;
}

/**
 * Keyboard event information for shortcuts.
 */
export interface KeyboardEventInfo {
    key: string;
    code: string;
    ctrlKey: boolean;
    shiftKey: boolean;
    altKey: boolean;
    metaKey: boolean;
}

// ============================================================================
// Penpal Communication Methods
// ============================================================================

/**
 * Methods exposed by the preload script (iframe child) to the parent editor.
 * The parent calls these methods to interact with the user's app DOM.
 * 
 * Note: Index signature required for Penpal Methods constraint.
 */
export interface PreloadMethods {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    [key: string]: (...args: any[]) => any;
    /**
     * Process the current DOM and return a tree of LayerNodes.
     * Called on initial load and when DOM changes need to be captured.
     */
    processDom(): Promise<LayerNode[]>;

    /**
     * Get detailed information about an element by its data-dev-id.
     * @param oid - The data-dev-id attribute value
     */
    getElementByOid(oid: string): Promise<ElementInfo | null>;

    /**
     * Apply inline styles to an element.
     * @param oid - The data-dev-id attribute value
     * @param styles - CSS properties to apply
     */
    updateStyle(oid: string, styles: Record<string, string>): Promise<void>;

    /**
     * Get all computed styles for an element.
     * @param oid - The data-dev-id attribute value
     */
    getComputedStyles(oid: string): Promise<Record<string, string>>;

    /**
     * Clear all inline styles applied by the editor.
     * @param oid - The data-dev-id attribute value
     */
    clearStyles(oid: string): Promise<void>;

    /**
     * Update a specific attribute on an element.
     * @param oid - The data-dev-id attribute value
     * @param name - Attribute name (e.g. 'className' or 'class')
     * @param value - New value
     */
    updateAttribute(oid: string, name: string, value: string): Promise<void>;

    /**
     * Highlight an element with a visual overlay.
     * @param oid - The data-dev-id attribute value
     */
    highlightElement(oid: string): Promise<void>;

    /**
     * Remove all highlight overlays.
     */
    clearHighlight(): Promise<void>;

    /**
     * Scroll an element into view.
     * @param oid - The data-dev-id attribute value
     */
    scrollToElement(oid: string): Promise<void>;

    /**
     * Get the current selection state (if any text is selected).
     */
    getSelection(): Promise<{ oid: string; text: string } | null>;

    /**
     * Update text content of an element.
     */
    updateTextContent(oid: string, text: string): Promise<boolean>;

    /**
     * Batch update multiple element styles, regenerating stylesheet only once.
     * @param updates - Map of OID → styles to apply
     */
    batchUpdateStyles(updates: Map<string, Record<string, string>>): Promise<void>;

    /**
     * Update multiple style properties on a single element.
     * @param oid - The data-dev-id attribute value
     * @param styles - Multiple CSS properties to apply
     */
    updateMultipleStyles(oid: string, styles: Record<string, string>): Promise<void>;

    /**
     * Soft delete an element (hide via CSS, for preview before code save).
     * @param oid - The data-dev-id of the element to delete
     * @returns true if element was found and hidden
     */
    softDeleteElement(oid: string): Promise<boolean>;

    /**
     * Restore a soft-deleted element (for undo preview).
     * @param oid - The data-dev-id of the element to restore
     * @returns true if element was found and restored
     */
    restoreDeletedElement(oid: string): Promise<boolean>;

    /**
     * Toggle interact mode. When enabled, the preload stops intercepting
     * user events so the iframe app works like a normal browser.
     */
    setInteractMode(enabled: boolean): Promise<void>;
}

/**
 * Methods exposed by the parent editor to the preload script (iframe child).
 * The preload script calls these to notify the parent of events.
 * 
 * Note: Index signature required for Penpal Methods constraint.
 */
export interface ParentMethods {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    [key: string]: (...args: any[]) => any;
    /**
     * Called when the DOM has been processed and layer tree is ready.
     * @param layerTree - The complete layer tree
     */
    onDomProcessed(layerTree: LayerNode[]): void;

    /**
     * Called when an element with data-dev-id is clicked.
     * @param oid - The data-dev-id of the clicked element
     * @param event - Mouse event details
     */
    onElementClicked(oid: string, event: MouseEventInfo): void;

    /**
     * Called when hovering over an element with data-dev-id.
     * @param oid - The data-dev-id of the hovered element, or null when leaving
     */
    onElementHovered(oid: string | null): void;

    /**
     * Called when the iframe window is resized.
     * @param width - New viewport width
     * @param height - New viewport height
     */
    onWindowResized(width: number, height: number): void;

    /**
     * Called when the DOM has mutated and layer tree needs refresh.
     * @param layerTree - The updated layer tree
     */
    onDomMutated(layerTree: LayerNode[]): void;

    /**
     * Called when an element is double-clicked (for text editing).
     * @param oid - The data-dev-id of the element
     * @param event - Mouse event details
     */
    onElementDoubleClicked(oid: string, event: MouseEventInfo): void;

    /**
     * Called when a keyboard shortcut is pressed in the iframe.
     * @param event - Keyboard event details
     */
    onKeyboardShortcut(event: KeyboardEventInfo): void;

    /**
     * Called when the preload script is ready and connection is established.
     */
    onPreloadReady(): void;

    /**
     * Called when dragging starts on an element.
     * @param oid - The data-dev-id of the dragged element
     */
    onDragStart(oid: string): void;

    /**
     * Called when the dragged element moves.
     * @param x - Current client X position
     * @param y - Current client Y position
     * @param dropInfo - Potential drop target info with layout awareness
     */
    onDragMove(x: number, y: number, dropInfo: DropTargetInfo | null): void;

    /**
     * Called when dragging ends (drop).
     * @param dropInfo - Final drop target info, or null if cancelled/invalid
     */
    onDragEnd(dropInfo: DropTargetInfo | null): void;

    /**
     * Called when text editing starts on an element.
     */
    onTextEditStart: (info: {
        oid: string;
        text: string;
        rect: { left: number; top: number; width: number; height: number };
        styles: {
            fontSize: string;
            fontWeight: string;
            fontFamily: string;
            color: string;
            textAlign: 'left' | 'center' | 'right';
            lineHeight: string;
        };
    }) => void;

    /**
     * Called when a wheel event occurs in the iframe.
     * Forwards to parent canvas for zoom/pan handling.
     */
    onWheel(deltaX: number, deltaY: number, ctrlKey: boolean): void;

    /**
     * Called when inline text editing is complete.
     * @param oid - The data-dev-id of the edited element
     * @param oldText - Original text before editing
     * @param newText - New text after editing
     */
    onTextChanged(oid: string, oldText: string, newText: string): void;

    /**
     * Called when an element's rect changes during inline editing.
     * Allows the selection overlay to update in real-time.
     * @param oid - The data-dev-id of the element
     * @param rect - The updated bounding rect
     */
    onElementRectUpdated(oid: string, rect: SerializableDOMRect): void;

    /**
     * Called when a preview error occurs in the iframe.
     * Used for build errors, runtime errors, and connection failures.
     * @param error - The error details
     */
    onPreviewError(error: PreviewError): void;
}

// ============================================================================
// Connection Types
// ============================================================================

/**
 * Penpal connection state for the editor store.
 */
export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

/**
 * Configuration for iframe connection.
 */
export interface IframeConnectionConfig {
    /** Target origin for postMessage security */
    targetOrigin: string;

    /** Connection timeout in milliseconds */
    timeout?: number;

    /** Enable debug logging */
    debug?: boolean;
}

// ============================================================================
// Style Update Types
// ============================================================================

/**
 * Represents a pending style change before applying.
 */
export interface StyleChange {
    oid: string;
    property: string;
    value: string;
    previousValue?: string;
}

/**
 * Batch of style changes for undo/redo support.
 */
export interface StyleChangeBatch {
    id: string;
    timestamp: number;
    changes: StyleChange[];
}

// ============================================================================
// Preview Error Types (for Penpal resilience)
// ============================================================================

/**
 * Types of errors that can occur in the preview iframe.
 * Used for error detection and reporting to parent editor.
 */
export type PreviewErrorType =
    | 'BUILD_ERROR'        // Next.js/Webpack build failure
    | 'RUNTIME_ERROR'      // JavaScript runtime error
    | 'PROMISE_REJECTION'  // Unhandled promise rejection
    | 'CONNECTION_FAILED'  // Penpal connection timeout
    | 'UNKNOWN';           // Unknown error type

/**
 * Represents an error in the preview iframe.
 * Sent to parent editor via Penpal or postMessage fallback.
 */
export interface PreviewError {
    /** Type of error */
    type: PreviewErrorType;
    /** Human-readable error message */
    message: string;
    /** Source file URL if available */
    source?: string;
    /** Line number if available */
    line?: number;
    /** Column number if available */
    col?: number;
    /** Stack trace if available */
    stack?: string;
    /** Timestamp when error occurred */
    timestamp: number;
}

