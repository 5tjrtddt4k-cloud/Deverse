import { makeAutoObservable, runInAction } from 'mobx';
import type { EditorEngine } from './EditorEngine';
import type { LayerNode } from '@/types/preload';

/**
 * SelectionManager - Manages UI selection and hover state
 * 
 * Extracted from ElementsManager to separate concerns.
 */
export class SelectionManager {
    public readonly engine: EditorEngine;

    // ============================================================================
    // Observable State
    // ============================================================================

    /** Currently selected element OIDs (supports multi-select with Shift) */
    selectedOids: string[] = [];

    /** Currently hovered element OID */
    hoveredOid: string | null = null;

    /** Frame ID where the hover is happening */
    hoveredFrameId: string | null = null;

    /** Computed styles for the currently selected element */
    currentStyles: Record<string, string> = {};

    /** Loading state for styles */
    isLoadingStyles: boolean = false;

    /** Generation counter to discard stale style fetch results */
    private styleRequestId: number = 0;

    /** Frame ID that current styles were fetched from */
    private stylesFrameId: string | null = null;

    constructor(engine: EditorEngine) {
        this.engine = engine;
        makeAutoObservable(this, {
            engine: false,
        });
    }

    // ============================================================================
    // Selection Methods
    // ============================================================================

    /**
     * Select an element by OID
     * @param oid - Element OID to select
     * @param multi - If true, add to selection (Shift+click behavior)
     */
    select(oid: string, multi: boolean = false): void {
        const currentFrameId = this.engine.frameManager.activeFrameId;

        // Skip if already selected AND styles were fetched from the same frame
        if (!multi && this.selectedOids.length === 1 && this.selectedOids[0] === oid
            && this.stylesFrameId === currentFrameId) {
            console.log('[SelectionManager] Already selected in same frame, skipping:', oid);
            return;
        }

        runInAction(() => {
            if (multi) {
                // Toggle in multi-select mode
                if (this.selectedOids.includes(oid)) {
                    // Remove from selection if already selected
                    this.selectedOids = this.selectedOids.filter((id) => id !== oid);
                } else {
                    // Add to selection
                    this.selectedOids = [...this.selectedOids, oid];
                }
            } else {
                // Single select replaces entire selection
                this.selectedOids = [oid];
            }
        });

        console.log('[SelectionManager] Selected:', this.selectedOids);

        // Fetch styles if single selection
        if (this.selectedOids.length === 1) {
            this.fetchComputedStyles(this.selectedOids[0]);
        } else {
            runInAction(() => {
                this.currentStyles = {};
            });
        }
    }

    /**
     * Clear all selection
     */
    clearSelection(): void {
        runInAction(() => {
            this.selectedOids = [];
        });
        console.log('[SelectionManager] Selection cleared');
    }

    // ============================================================================
    // Hover Methods
    // ============================================================================

    /**
     * Set hovered element
     * @param oid - Element OID to hover, or null to clear hover
     * @param frameId - Frame ID where the hover is happening
     */
    hover(oid: string | null, frameId?: string): void {
        // Only update if different to avoid unnecessary re-renders
        if (this.hoveredOid !== oid || this.hoveredFrameId !== (frameId ?? null)) {
            runInAction(() => {
                this.hoveredOid = oid;
                this.hoveredFrameId = frameId ?? null;
            });
        }
    }

    // ============================================================================
    // Computed Properties
    // ============================================================================

    /**
     * Check if any elements are selected
     */
    get hasSelection(): boolean {
        return this.selectedOids.length > 0;
    }

    /**
     * Get the full LayerNode objects for all selected elements
     */
    get selectedElements(): LayerNode[] {
        // We still need to access ElementsManager for the tree lookup
        return this.selectedOids
            .map((oid) => this.engine.elementsManager.findNode(oid))
            .filter((node): node is LayerNode => node !== null);
    }

    /**
     * Get the first selected element's OID (for single selection scenarios)
     */
    get firstSelectedOid(): string | null {
        return this.selectedOids[0] ?? null;
    }

    /**
     * Get the first selected element's LayerNode (for single selection scenarios)
     */
    get firstSelectedElement(): LayerNode | null {
        return this.selectedElements[0] ?? null;
    }

    /**
     * Get the count of selected elements
     */
    get selectionCount(): number {
        return this.selectedOids.length;
    }

    /**
     * Check if a specific OID is currently selected
     */
    isSelected(oid: string): boolean {
        return this.selectedOids.includes(oid);
    }

    /**
     * Check if a specific OID is currently hovered
     */
    isHovered(oid: string): boolean {
        return this.hoveredOid === oid;
    }

    /**
     * Get the hovered element's LayerNode
     */
    get hoveredElement(): LayerNode | null {
        return this.hoveredOid ? this.engine.elementsManager.findNode(this.hoveredOid) : null;
    }

    /**
     * Validate against new layer tree
     * Removes OIDs that no longer exist
     */
    validateAgainstTree(allOids: Set<string>): void {
        const validSelection = this.selectedOids.filter((oid) => allOids.has(oid));

        if (validSelection.length !== this.selectedOids.length) {
            console.log('[SelectionManager] Pruning invalid OIDs from selection');
            runInAction(() => {
                this.selectedOids = validSelection;
            });
        }

        // Also validate hover
        if (this.hoveredOid && !allOids.has(this.hoveredOid)) {
            runInAction(() => {
                this.hoveredOid = null;
                this.hoveredFrameId = null;
            });
        }
    }

    // ============================================================================
    // Style Methods
    // ============================================================================

    /**
     * Fetch computed styles for an element
     * @param oid - Element OID
     */
    async fetchComputedStyles(oid: string): Promise<void> {
        const preload = this.engine.frameManager.getPreload();
        if (!preload) return;

        // Increment generation counter — stale responses will be discarded
        const requestId = ++this.styleRequestId;

        runInAction(() => {
            this.isLoadingStyles = true;
        });

        try {
            const styles = await preload.getComputedStyles(oid);

            // Discard if a newer request has been made (user clicked another element)
            if (requestId !== this.styleRequestId) return;

            runInAction(() => {
                this.currentStyles = styles;
                this.isLoadingStyles = false;
                this.stylesFrameId = this.engine.frameManager.activeFrameId;
            });
        } catch (error) {
            // Only update state if this is still the latest request
            if (requestId !== this.styleRequestId) return;

            console.error('[SelectionManager] Failed to fetch styles:', error);
            runInAction(() => {
                this.isLoadingStyles = false;
            });
        }
    }

    /**
     * Optimistically update a single style property in currentStyles.
     * Used by the properties panel to reflect scrubber/input changes immediately
     * without waiting for the debounced round-trip through the iframe.
     */
    optimisticUpdateStyle(property: string, value: string): void {
        runInAction(() => {
            this.currentStyles = { ...this.currentStyles, [property]: value };
        });
    }

    /**
     * Update styles for an element
     * @param oid - Element OID
     * @param styles - Styles to apply
     */
    async updateStyle(oid: string, styles: Record<string, string>): Promise<void> {
        const preload = this.engine.frameManager.getPreload();
        if (!preload) return;

        // Optimistic update
        runInAction(() => {
            this.currentStyles = { ...this.currentStyles, ...styles };
        });

        await preload.updateStyle(oid, styles);

        // Refresh computed styles to ensure accuracy (some might not apply)
        await this.fetchComputedStyles(oid);
    }
}
