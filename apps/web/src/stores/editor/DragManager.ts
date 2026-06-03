import { makeAutoObservable, runInAction } from 'mobx';
import type { EditorEngine } from './EditorEngine';

/**
 * DragManager - Manages Drag & Drop state
 * 
 * Extracted from ElementsManager to separate concerns.
 */
export class DragManager {
    public readonly engine: EditorEngine;

    /** Drag operation state */
    dragState: DragState = {
        isDragging: false,
        dragOid: null,
        dropTarget: null,
        ghostPosition: null,
    };

    constructor(engine: EditorEngine) {
        this.engine = engine;
        makeAutoObservable(this, {
            engine: false,
        });
    }

    // ============================================================================
    // Drag Methods
    // ============================================================================

    /**
     * Start a drag operation
     * @param oid - The OID being dragged
     */
    startDrag(oid: string): void {
        runInAction(() => {
            this.dragState = {
                isDragging: true,
                dragOid: oid,
                dropTarget: null,
                ghostPosition: null,
            };
        });
        console.log('[DragManager] Drag started:', oid);
    }

    /**
     * Update drag position and target
     * @param x - Client X position
     * @param y - Client Y position
     * @param dropTarget - Current drop target info
     */
    updateDrag(x: number, y: number, dropTarget: { parentOid: string; index: number } | null): void {
        if (!this.dragState.isDragging) return;

        runInAction(() => {
            this.dragState.ghostPosition = { x, y };
            this.dragState.dropTarget = dropTarget;
        });
    }

    /**
     * End the drag operation
     */
    endDrag(): void {
        runInAction(() => {
            this.dragState = {
                isDragging: false,
                dragOid: null,
                dropTarget: null,
                ghostPosition: null,
            };
        });
        console.log('[DragManager] Drag ended');
    }
}

/**
 * State of a drag operation
 */
export interface DragState {
    isDragging: boolean;
    dragOid: string | null;
    dropTarget: { parentOid: string; index: number } | null;
    ghostPosition: { x: number; y: number } | null;
}
