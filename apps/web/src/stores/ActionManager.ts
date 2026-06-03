import { makeAutoObservable, runInAction } from 'mobx';
import type { Action } from '@/types/actions';
import type { RootStore } from './RootStore';

/**
 * ActionManager - MobX store for recording and dispatching actions
 * 
 * Orchestrates the action flow:
 * 1. Record action → add to history
 * 2. Dispatch to CodeManager → transform code
 * 3. Trigger file save → HMR reload
 * 
 * Note: This is a lightweight version for Week 3-4.
 * Full implementation with more features in Week 5-6.
 */
export class ActionManager {
    rootStore: RootStore;

    // Currently pending action (for UI feedback)
    pendingAction: Action | null = null;

    // Flag when action is being processed
    isProcessing: boolean = false;

    constructor(rootStore: RootStore) {
        this.rootStore = rootStore;
        makeAutoObservable(this, {
            rootStore: false,
        });
    }

    // ============================================================================
    // Action Recording
    // ============================================================================

    /**
     * Record an action - the main entry point for all edits
     * 
     * Flow:
     * 1. Add to history (for undo/redo)
     * 2. Enrich with file path from OID mapping
     * 3. Apply code transformation
     * 4. File write triggers HMR
     */
    async recordAction(action: Action): Promise<boolean> {
        if (this.isProcessing) {
            console.warn('[ActionManager] Already processing an action');
            return false;
        }

        runInAction(() => {
            this.pendingAction = action;
            this.isProcessing = true;
        });

        try {
            const { historyManager, codeManager } = this.rootStore;

            // 1. Enrich action with file path if missing
            const enrichedAction = codeManager.enrichAction(action);

            // 2. Add to history (for undo/redo)
            historyManager.push(enrichedAction);

            // 3. Apply code transformation (debounced file write inside)
            const success = await codeManager.applyAction(enrichedAction);

            if (success) {
                console.log(`[ActionManager] Recorded: ${enrichedAction.description}`);
            } else {
                console.warn(`[ActionManager] Failed to apply: ${enrichedAction.description}`);
            }

            return success;
        } catch (error) {
            console.error('[ActionManager] Error recording action:', error);
            return false;
        } finally {
            runInAction(() => {
                this.pendingAction = null;
                this.isProcessing = false;
            });
        }
    }

    // ============================================================================
    // Undo/Redo
    // ============================================================================

    /**
     * Undo the last action
     */
    async undo(): Promise<boolean> {
        const { historyManager, codeManager } = this.rootStore;

        const action = historyManager.undo();
        if (!action) {
            console.log('[ActionManager] Nothing to undo');
            return false;
        }

        runInAction(() => {
            this.isProcessing = true;
        });

        try {
            const success = await codeManager.revertAction(action);
            if (success) {
                console.log(`[ActionManager] Undid: ${action.description}`);
            }
            return success;
        } finally {
            runInAction(() => {
                this.isProcessing = false;
            });
        }
    }

    /**
     * Redo the last undone action
     */
    async redo(): Promise<boolean> {
        const { historyManager, codeManager } = this.rootStore;

        const action = historyManager.redo();
        if (!action) {
            console.log('[ActionManager] Nothing to redo');
            return false;
        }

        runInAction(() => {
            this.isProcessing = true;
        });

        try {
            const success = await codeManager.applyAction(action);
            if (success) {
                console.log(`[ActionManager] Redid: ${action.description}`);
            }
            return success;
        } finally {
            runInAction(() => {
                this.isProcessing = false;
            });
        }
    }

    // ============================================================================
    // Utilities
    // ============================================================================

    /**
     * Get all recorded actions (for export/debug)
     */
    getActions(): Action[] {
        return this.rootStore.historyManager.undoStack;
    }

    /**
     * Check if can undo
     */
    get canUndo(): boolean {
        return this.rootStore.historyManager.canUndo;
    }

    /**
     * Check if can redo
     */
    get canRedo(): boolean {
        return this.rootStore.historyManager.canRedo;
    }
}
