import { makeAutoObservable, runInAction } from 'mobx';
import type { Action } from '@/types/actions';
import { canMergeActions, mergeStyleActions, isStyleAction } from '@/types/actions';
import { isPathfinderMetadata, parseMetadata } from '@/lib/parser/metadata';
import type { EditorEngine } from './EditorEngine';

/**
 * ActionManager - Central hub for recording and dispatching editor actions
 *
 * This manager is the entry point for all visual edits:
 * 1. Receives actions from UI components (e.g., PropertiesPanel)
 * 2. Validates the action has required fields
 * 3. Dispatches to HistoryManager for undo/redo stack
 * 4. Dispatches to CodeManager for source code transformation
 * 5. Tracks pending actions for UI loading states
 *
 * Every visual edit goes through recordAction():
 * PropertiesPanel.onChange → createAction() → actionManager.recordAction()
 *
 * @see visual_editor_architecture.md Section 3.5
 */
export class ActionManager {
    /** Reference to parent EditorEngine for cross-manager communication */
    private engine: EditorEngine;

    // ============================================================================
    // Observable State
    // ============================================================================

    /** Currently processing action (for UI loading states) */
    pendingAction: Action | null = null;

    /** Flag indicating if an action is currently being processed */
    isProcessing: boolean = false;

    /** Last error that occurred during action processing */
    lastError: string | null = null;

    // ============================================================================
    // Internal State (non-observable)
    // ============================================================================

    /** Action queue for batching multiple rapid actions */
    private actionQueue: Action[] = [];

    /** Debounce timeout for coalescing rapid actions */
    private coalesceTimeout: ReturnType<typeof setTimeout> | null = null;

    /** Time window for coalescing similar actions (ms) */
    private readonly COALESCE_DELAY_MS = 300;

    constructor(engine: EditorEngine) {
        this.engine = engine;
        // Cast to avoid TypeScript error with private properties in MobX annotations
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        makeAutoObservable(this, {
            engine: false,
            actionQueue: false,
            coalesceTimeout: false,
        } as any);
    }

    // ============================================================================
    // Action Recording
    // ============================================================================

    /**
     * Record a new action - the main entry point for all edits
     *
     * Flow:
     * 1. Validate action has required fields
     * 2. Enrich with file path from OID mapping (if missing)
     * 3. Add to history (for undo/redo)
     * 4. Apply code transformation
     * 5. File write triggers HMR
     *
     * @param action - The action to record
     * @returns True if action was successfully recorded, false otherwise
     */
    async recordAction(action: Action): Promise<boolean> {
        // Prevent concurrent action processing
        if (this.isProcessing) {
            console.warn('[ActionManager] Already processing an action, queuing:', action.type);
            this.actionQueue.push(action);
            return false;
        }

        // Validate action
        const validationError = this.validateAction(action);
        if (validationError) {
            console.warn('[ActionManager] Invalid action:', validationError);
            runInAction(() => {
                this.lastError = validationError;
            });
            return false;
        }

        runInAction(() => {
            this.pendingAction = action;
            this.isProcessing = true;
            this.lastError = null;
        });

        try {
            // Step 1: Enrich action with file path if missing
            const enrichedAction = this.enrichAction(action);

            // Step 2: Check for action coalescing (merge rapid similar edits)
            const finalAction = this.coalesceWithLastAction(enrichedAction);

            // Step 3: Add to history (enables undo)
            this.engine.historyManager.push(finalAction);

            // Step 4: Apply code transformation and save
            const success = await this.applyActionToCode(finalAction);

            if (!success) {
                console.warn('[ActionManager] Action application failed (blocked or error)');
                this.rollbackAction();
                return false;
            }

            console.log(
                `[ActionManager] Action recorded: ${finalAction.type} - "${finalAction.description}"`
            );
            return true;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            console.error('[ActionManager] Failed to record action:', errorMessage);

            runInAction(() => {
                this.lastError = errorMessage;
            });

            // Rollback: remove from history
            this.rollbackAction();

            return false;
        } finally {
            runInAction(() => {
                this.pendingAction = null;
                this.isProcessing = false;
            });

            // Process any queued actions
            await this.processQueue();
        }
    }

    /**
     * Record multiple actions in sequence (batch operation)
     *
     * @param actions - Array of actions to record
     * @returns Number of successfully recorded actions
     */
    async batchActions(actions: Action[]): Promise<number> {
        let successCount = 0;

        for (const action of actions) {
            const success = await this.recordAction(action);
            if (success) {
                successCount++;
            }
        }

        console.log(`[ActionManager] Batch complete: ${successCount}/${actions.length} actions`);
        return successCount;
    }

    // ============================================================================
    // Undo/Redo Passthrough
    // ============================================================================

    /**
     * Undo the last action
     * Delegates to HistoryManager and applies the inverse transform
     */
    async undo(): Promise<boolean> {
        if (!this.engine.historyManager.canUndo) {
            console.log('[ActionManager] Nothing to undo');
            return false;
        }

        const action = this.popUndoAction();
        if (!action) return false;

        runInAction(() => {
            this.isProcessing = true;
        });

        try {
            // Apply inverse transformation
            await this.revertActionInCode(action);
            console.log(`[ActionManager] Undid: "${action.description}"`);
            return true;
        } catch (error) {
            console.error('[ActionManager] Undo failed:', error);
            // Re-push to undo stack on failure
            this.engine.historyManager.push(action);
            return false;
        } finally {
            runInAction(() => {
                this.isProcessing = false;
            });
        }
    }

    /**
     * Redo the last undone action
     * Delegates to HistoryManager and reapplies the transform
     */
    async redo(): Promise<boolean> {
        if (!this.engine.historyManager.canRedo) {
            console.log('[ActionManager] Nothing to redo');
            return false;
        }

        const action = this.popRedoAction();
        if (!action) return false;

        runInAction(() => {
            this.isProcessing = true;
        });

        try {
            await this.applyActionToCode(action);
            // Push back to undo stack
            this.engine.historyManager.push(action);
            console.log(`[ActionManager] Redid: "${action.description}"`);
            return true;
        } catch (error) {
            console.error('[ActionManager] Redo failed:', error);
            return false;
        } finally {
            runInAction(() => {
                this.isProcessing = false;
            });
        }
    }

    // ============================================================================
    // Action Utilities
    // ============================================================================

    /**
     * Get all recorded actions from history (for export/debug)
     */
    getActions(): Action[] {
        return [...this.engine.historyManager.undoStack];
    }

    /**
     * Serialize all actions to JSON string (for export)
     */
    serializeActions(): string {
        return JSON.stringify(this.getActions(), null, 2);
    }

    /**
     * Clear the last error
     */
    clearError(): void {
        runInAction(() => {
            this.lastError = null;
        });
    }

    // ============================================================================
    // Computed Properties
    // ============================================================================

    /** Check if there's a pending action being processed */
    get hasPendingAction(): boolean {
        return this.pendingAction !== null;
    }

    /** Check if undo is available */
    get canUndo(): boolean {
        return this.engine.historyManager.canUndo;
    }

    /** Check if redo is available */
    get canRedo(): boolean {
        return this.engine.historyManager.canRedo;
    }

    /** Get count of actions in history */
    get actionCount(): number {
        return this.engine.historyManager.undoStack.length;
    }

    /** Check if there are queued actions waiting */
    get hasQueuedActions(): boolean {
        return this.actionQueue.length > 0;
    }

    // ============================================================================
    // Private Methods
    // ============================================================================

    /**
     * Validate that an action has all required fields
     */
    private validateAction(action: Action): string | null {
        if (!action) {
            return 'Action is null or undefined';
        }
        if (!action.type) {
            return 'Action missing required field: type';
        }
        if (!action.targetOid) {
            return 'Action missing required field: targetOid';
        }
        if (!action.id) {
            return 'Action missing required field: id';
        }
        if (action.before === undefined || action.after === undefined) {
            return 'Action missing before/after state';
        }
        return null;
    }

    /**
     * Enrich action with file path if missing.
     *
     * For new-style Pathfinder OIDs ("src/app/page.tsx:42:8") the filePath is
     * encoded in the OID string itself — no map lookup needed.
     *
     * For old-style hash OIDs ("a3f72b1") we fall back to the oidMap built from
     * source files that already have data-dev-id attributes.
     */
    private enrichAction(action: Action): Action {
        if (action.filePath) {
            return action;
        }

        // New-style: parse filePath directly from the metadata string
        if (isPathfinderMetadata(action.targetOid)) {
            const loc = parseMetadata(action.targetOid);
            if (loc) {
                // Pathfinder emits paths relative to the Next.js project root
                // (e.g. "app/page.tsx"), but the WebSocket FileService resolves
                // paths from the workspace root where frontend lives in a
                // "frontend/" subdirectory.  Prepend the prefix so reads/writes
                // land in the right place.
                const filePath = loc.filePath.startsWith('frontend/')
                    ? loc.filePath
                    : `frontend/${loc.filePath}`;
                return { ...action, filePath };
            }
        }

        // Old-style fallback: look up in OID map
        const mapping = this.engine.codeManager.oidMap.get(action.targetOid);
        if (mapping) {
            return { ...action, filePath: mapping.filePath };
        }

        console.warn(`[ActionManager] No file path found for OID: ${action.targetOid}`);
        return action;
    }

    /**
     * Check if the new action can be coalesced with the last action
     * Coalescing merges rapid similar edits into one (e.g., typing)
     */
    private coalesceWithLastAction(action: Action): Action {
        const lastAction = this.engine.historyManager.undoStack[
            this.engine.historyManager.undoStack.length - 1
        ];

        if (!lastAction) {
            return action;
        }

        // Check if actions can be merged
        if (canMergeActions(lastAction, action)) {
            // Remove the last action (we'll replace it with merged version)
            this.engine.historyManager.undoStack.pop();

            // Merge style actions specifically
            if (isStyleAction(lastAction) && isStyleAction(action)) {
                console.log('[ActionManager] Coalescing style actions');
                return mergeStyleActions(lastAction, action);
            }

            // For other types, keep the new action but preserve original "before" state
            return {
                ...action,
                before: lastAction.before,
            };
        }

        return action;
    }

    /**
     * Apply action transformation to code
     */
    private async applyActionToCode(action: Action): Promise<boolean> {
        // Check if CodeManager has applyAction method
        if (typeof this.engine.codeManager.applyAction === 'function') {
            return await this.engine.codeManager.applyAction(action);
        } else {
            // Stub mode - just log
            console.log('[ActionManager] CodeManager.applyAction not yet implemented');
            return true; // Simulate success in stub mode
        }
    }

    /**
     * Revert action transformation in code (for undo)
     */
    private async revertActionInCode(action: Action): Promise<void> {
        // Check if CodeManager has revertAction method
        if (typeof this.engine.codeManager.revertAction === 'function') {
            await this.engine.codeManager.revertAction(action);
        } else {
            // Stub mode - just log
            console.log('[ActionManager] CodeManager.revertAction not yet implemented');
        }
    }

    /**
     * Rollback the last action from history (on failure)
     */
    private rollbackAction(): void {
        if (this.engine.historyManager.undoStack.length > 0) {
            this.engine.historyManager.undoStack.pop();
            console.log('[ActionManager] Rolled back action from history');
        }
    }

    /**
     * Pop action from undo stack (for undo operation)
     */
    private popUndoAction(): Action | null {
        const stack = this.engine.historyManager.undoStack;
        if (stack.length === 0) return null;

        const action = stack.pop()!;
        this.engine.historyManager.redoStack.push(action);
        return action;
    }

    /**
     * Pop action from redo stack (for redo operation)
     */
    private popRedoAction(): Action | null {
        const stack = this.engine.historyManager.redoStack;
        if (stack.length === 0) return null;

        return stack.pop()!;
    }

    /**
     * Process any queued actions
     */
    private async processQueue(): Promise<void> {
        if (this.actionQueue.length === 0) return;

        const nextAction = this.actionQueue.shift();
        if (nextAction) {
            console.log('[ActionManager] Processing queued action:', nextAction.type);
            await this.recordAction(nextAction);
        }
    }
}
