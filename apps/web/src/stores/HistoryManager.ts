import { makeAutoObservable } from 'mobx';
import type { Action } from '@/types/actions';
import type { RootStore } from './RootStore';

/**
 * HistoryManager - MobX store for undo/redo functionality
 * 
 * Maintains two stacks:
 * - undoStack: Actions that can be undone
 * - redoStack: Actions that were undone and can be redone
 * 
 * When a new action is pushed, redoStack is cleared.
 */
export class HistoryManager {
    rootStore: RootStore;

    // Action stacks
    undoStack: Action[] = [];
    redoStack: Action[] = [];

    // Maximum history size (prevent memory issues)
    maxHistorySize: number = 100;

    constructor(rootStore: RootStore) {
        this.rootStore = rootStore;
        makeAutoObservable(this, {
            rootStore: false,
        });
    }

    // ============================================================================
    // Actions
    // ============================================================================

    /**
     * Push an action onto the undo stack
     * Clears the redo stack (new action branch)
     */
    push(action: Action) {
        this.undoStack.push(action);
        this.redoStack = []; // Clear redo on new action

        // Limit history size
        if (this.undoStack.length > this.maxHistorySize) {
            this.undoStack.shift();
        }
    }

    /**
     * Undo the last action
     * Returns the action to be reverted
     */
    undo(): Action | null {
        if (!this.canUndo) return null;

        const action = this.undoStack.pop()!;
        this.redoStack.push(action);
        return action;
    }

    /**
     * Redo the last undone action
     * Returns the action to be reapplied
     */
    redo(): Action | null {
        if (!this.canRedo) return null;

        const action = this.redoStack.pop()!;
        this.undoStack.push(action);
        return action;
    }

    /**
     * Clear all history
     */
    clear() {
        this.undoStack = [];
        this.redoStack = [];
    }

    // ============================================================================
    // Computed Properties
    // ============================================================================

    get canUndo(): boolean {
        return this.undoStack.length > 0;
    }

    get canRedo(): boolean {
        return this.redoStack.length > 0;
    }

    get lastAction(): Action | null {
        return this.undoStack.length > 0
            ? this.undoStack[this.undoStack.length - 1]
            : null;
    }

    get historyCount(): number {
        return this.undoStack.length;
    }
}
