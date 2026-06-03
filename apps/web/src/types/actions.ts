/**
 * Action Type Definitions
 * 
 * Actions represent all editor edits as serializable objects for undo/redo,
 * sync, and action history. Every visual edit becomes an Action that can be
 * applied, reverted, and replayed.
 * 
 * IMPORTANT: All actions must be JSON-serializable (no functions, DOM refs, etc.)
 * 
 * @module src/types/actions
 */

// ============================================================================
// Base Types
// ============================================================================

/** All supported action types */
export type ActionType =
    | 'style'       // CSS class or inline style changes
    | 'text'        // Text content changes
    | 'insert'      // New element added
    | 'delete'      // Element removed
    | 'move'        // Element reordered in tree
    | 'attribute'   // Generic JSX attribute change
    | 'ai-generate' // AI-generated code (file-level)
    | 'group'       // Multiple elements grouped
    | 'ungroup';    // Group dissolved

/**
 * Base interface for all editor actions.
 * Every action must be fully JSON-serializable.
 */
export interface Action {
    /** Unique identifier (UUID) for this action */
    id: string;
    /** Type of action - determines which sub-interface applies */
    type: ActionType;
    /** Unix timestamp when action was created */
    timestamp: number;
    /** OID of the primary affected element */
    targetOid: string;
    /** File path containing the element */
    filePath: string;
    /** Human-readable description for undo menu */
    description: string;
    /** State before action (for revert/undo) */
    before: unknown;
    /** State after action (for apply/redo) */
    after: unknown;
}

// ============================================================================
// Specific Action Types
// ============================================================================

/**
 * Style change action - className and/or inline styles.
 * Most common action from Properties panel edits.
 */
export interface StyleAction extends Action {
    type: 'style';
    before: {
        className?: string;
        inlineStyles?: Record<string, string>;
    };
    after: {
        className?: string;
        inlineStyles?: Record<string, string>;
    };
}

/**
 * Text content change action.
 * Created when user edits text inline or via panel.
 */
export interface TextAction extends Action {
    type: 'text';
    before: { text: string };
    after: { text: string };
}

/**
 * Insert new element action.
 * Created when user adds element via quick-insert or drag from library.
 */
export interface InsertAction extends Action {
    type: 'insert';
    /** OID of parent element */
    parentOid: string;
    /** Position among siblings (0-indexed) */
    insertIndex: number;
    /** Nothing existed before */
    before: null;
    after: {
        /** JSX string of the new element */
        jsx: string;
        /** OID assigned to the new element */
        newOid: string;
    };
}

/**
 * Delete element action.
 * Stores full JSX for undo capability.
 */
export interface DeleteAction extends Action {
    type: 'delete';
    before: {
        /** Full JSX of deleted element (for undo restoration) */
        jsx: string;
        /** Parent OID it was removed from */
        parentOid: string;
        /** Position it was at (for restoration) */
        index: number;
    };
    /** Nothing after deletion */
    after: null;
}

/**
 * Move element action (reorder in tree or reposition if absolute).
 * Created during drag-and-drop reordering.
 */
export interface MoveAction extends Action {
    type: 'move';
    before: {
        parentOid: string;
        index: number;
        /** For absolute elements: original position */
        position?: { top: string; left: string };
    };
    after: {
        parentOid: string;
        index: number;
        /** For absolute elements: new position (top/left CSS values) */
        position?: { top: string; left: string };
    };
}

/**
 * Generic attribute change action.
 * For JSX attributes other than className/style.
 */
export interface AttributeAction extends Action {
    type: 'attribute';
    /** Attribute name being changed */
    attributeName: string;
    before: { value: string | null };
    after: { value: string | null };
}

/**
 * AI code generation action.
 * Tracks entire file changes from AI for undo.
 */
export interface AiGenerateAction extends Action {
    type: 'ai-generate';
    /** The user's prompt that generated this code */
    prompt: string;
    before: {
        /** Original file content */
        code: string;
    };
    after: {
        /** AI-generated content */
        code: string;
    };
}

// ============================================================================
// Type Guards
// ============================================================================

export function isStyleAction(action: Action): action is StyleAction {
    return action.type === 'style';
}

export function isTextAction(action: Action): action is TextAction {
    return action.type === 'text';
}

export function isInsertAction(action: Action): action is InsertAction {
    return action.type === 'insert';
}

export function isDeleteAction(action: Action): action is DeleteAction {
    return action.type === 'delete';
}

export function isMoveAction(action: Action): action is MoveAction {
    return action.type === 'move';
}

export function isAttributeAction(action: Action): action is AttributeAction {
    return action.type === 'attribute';
}

export function isAiGenerateAction(action: Action): action is AiGenerateAction {
    return action.type === 'ai-generate';
}

// ============================================================================
// Action Factory
// ============================================================================

/**
 * Create a new action with auto-generated ID and timestamp.
 * 
 * @param partial - Action fields without id and timestamp
 * @returns Complete action with generated id and timestamp
 * 
 * @example
 * const action = createAction<StyleAction>({
 *   type: 'style',
 *   targetOid: 'a3f72b1',
 *   filePath: 'src/app/page.tsx',
 *   description: 'Change background to red',
 *   before: { className: 'bg-blue-500' },
 *   after: { className: 'bg-red-500' },
 * });
 */
export function createAction<T extends Action>(
    partial: Omit<T, 'id' | 'timestamp'>
): T {
    return {
        ...partial,
        id: crypto.randomUUID(),
        timestamp: Date.now(),
    } as T;
}

/**
 * Create a style action with common defaults.
 */
export function createStyleAction(
    targetOid: string,
    filePath: string,
    before: StyleAction['before'],
    after: StyleAction['after'],
    description?: string
): StyleAction {
    return createAction<StyleAction>({
        type: 'style',
        targetOid,
        filePath,
        description: description ?? 'Style change',
        before,
        after,
    });
}

/**
 * Create a text action with common defaults.
 */
export function createTextAction(
    targetOid: string,
    filePath: string,
    beforeText: string,
    afterText: string,
    description?: string
): TextAction {
    return createAction<TextAction>({
        type: 'text',
        targetOid,
        filePath,
        description: description ?? 'Text change',
        before: { text: beforeText },
        after: { text: afterText },
    });
}

// ============================================================================
// Action Utilities
// ============================================================================

/**
 * Invert an action for undo (swap before/after).
 */
export function invertAction<T extends Action>(action: T): T {
    return {
        ...action,
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        before: action.after,
        after: action.before,
        description: `Undo: ${action.description}`,
    } as T;
}

/**
 * Check if an action can be merged with another (for coalescing rapid edits).
 * Actions can merge if they're the same type, target, and within 500ms.
 */
export function canMergeActions(a: Action, b: Action): boolean {
    return (
        a.type === b.type &&
        a.targetOid === b.targetOid &&
        a.filePath === b.filePath &&
        Math.abs(a.timestamp - b.timestamp) < 500
    );
}

/**
 * Merge two style actions into one (keeps first before, last after).
 */
export function mergeStyleActions(first: StyleAction, second: StyleAction): StyleAction {
    return {
        ...second,
        before: first.before,
        description: second.description,
    };
}
