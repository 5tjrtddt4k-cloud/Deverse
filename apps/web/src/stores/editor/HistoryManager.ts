import { makeAutoObservable, runInAction } from 'mobx';
import type { Action } from '@/types/actions';
import type { EditorEngine } from './EditorEngine';

/**
 * HistoryManager - Manages undo/redo stacks for editor actions
 *
 * Maintains two stacks:
 * - undoStack: Actions that can be undone (most recent at the end)
 * - redoStack: Actions that were undone and can be redone
 *
 * Stack operations:
 * - User makes edit: push to undoStack, clear redoStack
 * - User clicks Undo: pop from undoStack, push to redoStack, revert change
 * - User clicks Redo: pop from redoStack, push to undoStack, apply change
 *
 * Note: The actual code transformation is done by CodeManager.
 * HistoryManager only manages the action stacks.
 *
 * @see visual_editor_architecture.md Section 3.5
 */
export class HistoryManager {
    /** Reference to parent EditorEngine for cross-manager communication */
    private engine: EditorEngine;

    // ============================================================================
    // Observable State
    // ============================================================================

    /** Stack of actions that can be undone (most recent at end) */
    undoStack: Action[] = [];

    /** Stack of actions that can be redone (most recent at end) */
    redoStack: Action[] = [];

    /** Flag indicating if an undo/redo operation is in progress */
    isProcessing: boolean = false;

    // ============================================================================
    // Configuration
    // ============================================================================

    /** Maximum number of actions to keep in history */
    private readonly MAX_HISTORY_SIZE = 100;

    constructor(engine: EditorEngine) {
        this.engine = engine;
        // Cast to avoid TypeScript error with private properties in MobX annotations
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        makeAutoObservable(this, {
            engine: false,
        } as any);
    }

    // ============================================================================
    // Stack Operations
    // ============================================================================

    /**
     * Push a new action to the undo stack
     * Called by ActionManager when an action is recorded
     *
     * @param action - The action to add to history
     */
    push(action: Action): void {
        runInAction(() => {
            this.undoStack.push(action);

            // Clear redo stack - new action creates a new branch
            this.redoStack = [];

            // Limit history size to prevent memory issues
            if (this.undoStack.length > this.MAX_HISTORY_SIZE) {
                this.undoStack.shift(); // Remove oldest action
            }
        });

        console.log(
            `[HistoryManager] Pushed: "${action.description}" (stack: ${this.undoStack.length})`
        );
    }

    /**
     * Pop the last action from undo stack without moving to redo
     * Used for rollback on action failure
     *
     * @returns The popped action, or undefined if stack is empty
     */
    popUndo(): Action | undefined {
        if (this.undoStack.length === 0) {
            return undefined;
        }

        const action = this.undoStack.pop();
        console.log('[HistoryManager] Popped from undo stack (rollback)');
        return action;
    }

    // ============================================================================
    // Undo/Redo Operations
    // ============================================================================

    /**
     * Undo the last action
     * Moves action from undoStack to redoStack and reverts the code change
     *
     * @returns The undone action, or null if nothing to undo
     */
    async undo(): Promise<Action | null> {
        if (!this.canUndo) {
            console.log('[HistoryManager] Nothing to undo');
            return null;
        }

        if (this.isProcessing) {
            console.warn('[HistoryManager] Already processing undo/redo');
            return null;
        }

        let action: Action;
        runInAction(() => {
            this.isProcessing = true;
            action = this.undoStack.pop()!;
            this.redoStack.push(action);
        });

        try {
            // Revert the action in code
            let success = true;
            if (typeof this.engine.codeManager?.revertAction === 'function') {
                success = await this.engine.codeManager.revertAction(action!);
            }

            if (!success) {
                // Transform failed (element not found at line:col) — rollback stacks
                runInAction(() => {
                    this.redoStack.pop();
                    this.undoStack.push(action);
                });
                console.warn(`[HistoryManager] Undo transform failed for: "${action!.description}" — rolled back`);
                this.engine.errorManager?.report('Undo failed: element position may have shifted', 'warning', 'HistoryManager');
                return null;
            }

            console.log(`[HistoryManager] Undone: "${action!.description}"`);
            return action!;
        } catch (error) {
            // Rollback: put action back on undo stack
            runInAction(() => {
                this.redoStack.pop();
                this.undoStack.push(action);
            });

            console.error('[HistoryManager] Undo failed:', error);
            this.engine.errorManager?.report(
                error instanceof Error ? error : 'Undo operation failed',
                'error',
                'HistoryManager'
            );
            throw error;
        } finally {
            runInAction(() => {
                this.isProcessing = false;
            });
        }
    }

    /**
     * Redo the last undone action
     * Moves action from redoStack to undoStack and applies the code change
     *
     * @returns The redone action, or null if nothing to redo
     */
    async redo(): Promise<Action | null> {
        if (!this.canRedo) {
            console.log('[HistoryManager] Nothing to redo');
            return null;
        }

        if (this.isProcessing) {
            console.warn('[HistoryManager] Already processing undo/redo');
            return null;
        }

        let action: Action;
        runInAction(() => {
            this.isProcessing = true;
            action = this.redoStack.pop()!;
            this.undoStack.push(action);
        });

        try {
            // Apply the action again
            let success = true;
            if (typeof this.engine.codeManager?.applyAction === 'function') {
                success = await this.engine.codeManager.applyAction(action!);
            }

            if (!success) {
                // Transform failed — rollback stacks
                runInAction(() => {
                    this.undoStack.pop();
                    this.redoStack.push(action);
                });
                console.warn(`[HistoryManager] Redo transform failed for: "${action!.description}" — rolled back`);
                this.engine.errorManager?.report('Redo failed: element position may have shifted', 'warning', 'HistoryManager');
                return null;
            }

            console.log(`[HistoryManager] Redone: "${action!.description}"`);
            return action!;
        } catch (error) {
            // Rollback: put action back on redo stack
            runInAction(() => {
                this.undoStack.pop();
                this.redoStack.push(action);
            });

            console.error('[HistoryManager] Redo failed:', error);
            this.engine.errorManager?.report(
                error instanceof Error ? error : 'Redo operation failed',
                'error',
                'HistoryManager'
            );
            throw error;
        } finally {
            runInAction(() => {
                this.isProcessing = false;
            });
        }
    }

    /**
     * Clear all history (undo and redo stacks)
     * Called when switching projects or resetting editor
     */
    clear(): void {
        runInAction(() => {
            this.undoStack = [];
            this.redoStack = [];
            this.isProcessing = false;
        });
        console.log('[HistoryManager] Cleared all history');
    }

    // ============================================================================
    // Batch Operations
    // ============================================================================

    /**
     * Undo multiple actions at once
     *
     * @param count - Number of actions to undo
     * @returns Array of undone actions
     */
    async undoMultiple(count: number): Promise<Action[]> {
        const undoneActions: Action[] = [];
        const actualCount = Math.min(count, this.undoStack.length);

        for (let i = 0; i < actualCount; i++) {
            const action = await this.undo();
            if (action) {
                undoneActions.push(action);
            } else {
                break;
            }
        }

        console.log(`[HistoryManager] Undone ${undoneActions.length} actions`);
        return undoneActions;
    }

    /**
     * Redo multiple actions at once
     *
     * @param count - Number of actions to redo
     * @returns Array of redone actions
     */
    async redoMultiple(count: number): Promise<Action[]> {
        const redoneActions: Action[] = [];
        const actualCount = Math.min(count, this.redoStack.length);

        for (let i = 0; i < actualCount; i++) {
            const action = await this.redo();
            if (action) {
                redoneActions.push(action);
            } else {
                break;
            }
        }

        console.log(`[HistoryManager] Redone ${redoneActions.length} actions`);
        return redoneActions;
    }

    // ============================================================================
    // Computed Properties
    // ============================================================================

    /** Check if undo is available */
    get canUndo(): boolean {
        return this.undoStack.length > 0 && !this.isProcessing;
    }

    /** Check if redo is available */
    get canRedo(): boolean {
        return this.redoStack.length > 0 && !this.isProcessing;
    }

    /** Get description of action that would be undone */
    get undoDescription(): string | null {
        if (this.undoStack.length === 0) return null;
        return this.undoStack[this.undoStack.length - 1].description;
    }

    /** Get description of action that would be redone */
    get redoDescription(): string | null {
        if (this.redoStack.length === 0) return null;
        return this.redoStack[this.redoStack.length - 1].description;
    }

    /** Get current history stack size (undo stack) */
    get historySize(): number {
        return this.undoStack.length;
    }

    /** Get the last action in the undo stack */
    get lastAction(): Action | null {
        if (this.undoStack.length === 0) return null;
        return this.undoStack[this.undoStack.length - 1];
    }

    /** Get summary of current history state */
    get historySummary(): { undoCount: number; redoCount: number } {
        return {
            undoCount: this.undoStack.length,
            redoCount: this.redoStack.length,
        };
    }

    // ============================================================================
    // Serialization
    // ============================================================================

    /**
     * Export history to JSON (for debugging/persistence)
     */
    exportHistory(): string {
        return JSON.stringify(
            {
                undoStack: this.undoStack,
                redoStack: this.redoStack,
            },
            null,
            2
        );
    }

    /**
     * Import history from JSON (for restoration)
     * Warning: This replaces current history
     *
     * @param json - JSON string with undoStack and redoStack
     */
    importHistory(json: string): void {
        try {
            const data = JSON.parse(json);

            runInAction(() => {
                if (Array.isArray(data.undoStack)) {
                    this.undoStack = data.undoStack;
                }
                if (Array.isArray(data.redoStack)) {
                    this.redoStack = data.redoStack;
                }
            });

            console.log(
                `[HistoryManager] Imported history: ${this.undoStack.length} undo, ${this.redoStack.length} redo`
            );
        } catch (error) {
            console.error('[HistoryManager] Failed to import history:', error);
            this.engine.errorManager?.report(
                'Failed to restore history',
                'warning',
                'HistoryManager'
            );
        }
    }
}
