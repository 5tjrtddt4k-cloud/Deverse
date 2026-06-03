/**
 * Centralized Configuration Constants for DEVERSE Visual Editor
 * 
 * All magic numbers and configuration values should be defined here
 * to ensure consistency across the codebase and easy maintenance.
 */

// ============================================================================
// DOM / Element Identification
// ============================================================================

/** The attribute name used to identify elements in the visual editor */
export const OID_ATTRIBUTE = 'data-dev-id';

/** Class name prefix for DEVERSE-injected elements */
export const DEVERSE_PREFIX = '__deverse';

/** ID for the injected stylesheet */
export const STYLESHEET_ID = `${DEVERSE_PREFIX}_styles`;

/** ID for the highlight overlay container */
export const HIGHLIGHT_OVERLAY_ID = `${DEVERSE_PREFIX}_highlight`;

// ============================================================================
// Timing / Debounce Configuration (in milliseconds)
// ============================================================================

export const DEBOUNCE_MS = {
    /** Debounce for style property updates in Properties panel */
    STYLE_UPDATE: 300,

    /** Debounce for file write operations to prevent HMR spam */
    FILE_WRITE: 500,

    /** Debounce for MutationObserver callbacks */
    MUTATION_OBSERVER: 100,

    /** Debounce for search/filter inputs */
    SEARCH_INPUT: 200,

    /** Debounce for resize events */
    RESIZE: 150,
} as const;

/** Hold duration before drag starts (prevents accidental drags on click) */
export const DRAG_HOLD_MS = 150;

/** Timeout for WebSocket reconnection attempts */
export const WS_RECONNECT_DELAY_MS = 1000;

/** Maximum timeout for WebSocket reconnection (exponential backoff cap) */
export const WS_MAX_RECONNECT_DELAY_MS = 30000;

/** Timeout for restoring selection after HMR */
export const HMR_SELECTION_RESTORE_TIMEOUT_MS = 5000;

// ============================================================================
// Limits / Thresholds
// ============================================================================

export const LIMITS = {
    /** Maximum actions in undo/redo history */
    MAX_HISTORY_SIZE: 100,

    /** Maximum text content length to display in layer node */
    MAX_TEXT_CONTENT: 100,

    /** Maximum depth for DOM traversal */
    MAX_DOM_DEPTH: 50,

    /** Maximum errors to store in ErrorManager */
    MAX_ERRORS: 50,

    /** Maximum WebSocket reconnection attempts */
    MAX_RECONNECT_ATTEMPTS: 10,

    /** Maximum file size for auto-OID injection (in bytes) */
    MAX_AUTO_OID_FILE_SIZE: 1024 * 1024, // 1MB
} as const;

// ============================================================================
// Performance Thresholds (for monitoring)
// ============================================================================

export const PERF_THRESHOLDS_MS = {
    /** Target time for click to selection */
    CLICK_TO_SELECTION: 50,

    /** Target time for DOM processing */
    DOM_PROCESSING: 100,

    /** Target time for style update visual feedback */
    STYLE_UPDATE_FEEDBACK: 16, // 60fps

    /** Target time for AST transformation */
    AST_TRANSFORM: 200,

    /** Target time for file save */
    FILE_SAVE: 100,
} as const;

// ============================================================================
// Storage Keys
// ============================================================================

export const STORAGE_KEYS = {
    /** LocalStorage key for pending selection (HMR persistence) */
    PENDING_SELECTION: 'deverse-pending-selection',

    /** LocalStorage key for editor preferences */
    EDITOR_PREFERENCES: 'deverse-editor-preferences',

    /** LocalStorage key for layer panel expanded state */
    LAYER_EXPANDED_STATE: 'deverse-layer-expanded',
} as const;

// ============================================================================
// File System Configuration
// ============================================================================

export const FILE_CONFIG = {
    /** Directories to include in file scanning */
    INCLUDE_DIRS: ['src', 'app', 'pages', 'components'],

    /** Directories to exclude from file scanning */
    EXCLUDE_DIRS: ['node_modules', '.next', '.git', 'dist', 'build', 'coverage'],

    /** File extensions to process for OID injection */
    JSX_EXTENSIONS: ['.tsx', '.jsx', '.ts', '.js'],
} as const;

// ============================================================================
// UI Configuration
// ============================================================================

export const UI_CONFIG = {
    /** Default zoom level for canvas */
    DEFAULT_ZOOM: 1,

    /** Minimum zoom level */
    MIN_ZOOM: 0.1,

    /** Maximum zoom level */
    MAX_ZOOM: 3,

    /** Zoom step for mouse wheel */
    ZOOM_STEP: 0.1,

    /** Nudge distance for arrow key movement (pixels) */
    NUDGE_SMALL: 1,

    /** Nudge distance for Shift+arrow key movement (pixels) */
    NUDGE_LARGE: 10,

    /** Colors for selection overlay */
    SELECTION_COLOR: '#3b82f6', // blue-500

    /** Colors for hover overlay */
    HOVER_COLOR: '#6366f1', // indigo-500

    /** Colors for drop zone highlight */
    DROP_ZONE_COLOR: '#22c55e', // green-500

    /** Colors for invalid drop zone */
    INVALID_DROP_COLOR: '#ef4444', // red-500
} as const;

// ============================================================================
// Action Types (for type guards)
// ============================================================================

export const ACTION_TYPES = {
    STYLE: 'style',
    TEXT: 'text',
    MOVE: 'move',
    INSERT: 'insert',
    DELETE: 'delete',
    AI_GENERATE: 'ai-generate',
} as const;

export type ActionType = typeof ACTION_TYPES[keyof typeof ACTION_TYPES];
