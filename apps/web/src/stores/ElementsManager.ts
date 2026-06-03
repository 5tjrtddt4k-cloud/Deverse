import { makeAutoObservable, runInAction } from 'mobx';
import type { LayerNode, PreloadMethods } from '@/types/preload';
import type { RootStore } from './RootStore';

/**
 * ElementsManager - MobX store for tracking DOM element selection and layer tree
 * 
 * Manages:
 * - Selected element OIDs (supports multi-select)
 * - Hovered element OID
 * - Layer tree received from preload script
 * - Preload connection for live style updates
 */
export class ElementsManager {
    rootStore: RootStore;

    // Selection state
    selectedOids: string[] = [];
    hoveredOid: string | null = null;

    // Layer tree from preload (DOM hierarchy representation)
    layerTree: LayerNode[] = [];

    // Preload script connection (for calling style methods)
    private _preload: PreloadMethods | null = null;

    // Loading state for computed styles
    isLoadingStyles: boolean = false;
    currentStyles: Record<string, string> = {};

    constructor(rootStore: RootStore) {
        this.rootStore = rootStore;
        makeAutoObservable(this, {
            rootStore: false,
            _preload: false,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);
    }

    // ============================================================================
    // Preload Connection
    // ============================================================================

    /**
     * Set the preload methods reference
     * Called when Frame connects to the preload script via Penpal
     */
    setPreload(preload: PreloadMethods | null) {
        this._preload = preload;
    }

    /**
     * Get the current preload methods reference
     */
    getPreload(): PreloadMethods | null {
        return this._preload;
    }

    /**
     * Check if preload is connected
     */
    get isPreloadConnected(): boolean {
        return this._preload !== null;
    }

    // ============================================================================
    // Style Methods (wrapper around preload)
    // ============================================================================

    /**
     * Fetch computed styles for an element
     */
    async fetchComputedStyles(oid: string): Promise<Record<string, string>> {
        if (!this._preload) {
            console.warn('[ElementsManager] No preload connection');
            return {};
        }

        this.isLoadingStyles = true;
        try {
            const styles = await this._preload.getComputedStyles(oid);
            runInAction(() => {
                this.currentStyles = styles;
                this.isLoadingStyles = false;
            });
            return styles;
        } catch (error) {
            console.error('[ElementsManager] Failed to fetch styles:', error);
            runInAction(() => {
                this.isLoadingStyles = false;
            });
            return {};
        }
    }

    /**
     * Update styles on an element (instant visual feedback)
     */
    async updateStyle(oid: string, styles: Record<string, string>): Promise<void> {
        if (!this._preload) {
            console.warn('[ElementsManager] No preload connection');
            return;
        }

        try {
            await this._preload.updateStyle(oid, styles);
            // Update local cache
            runInAction(() => {
                this.currentStyles = { ...this.currentStyles, ...styles };
            });
        } catch (error) {
            console.error('[ElementsManager] Failed to update style:', error);
        }
    }

    // ============================================================================
    // Selection Actions
    // ============================================================================

    /**
     * Select an element by OID
     * @param oid - The data-dev-id of the element
     * @param multi - If true, add to selection (Shift+click), otherwise replace selection
     */
    select(oid: string, multi: boolean = false) {
        if (multi) {
            // Toggle selection for multi-select
            if (this.selectedOids.includes(oid)) {
                this.selectedOids = this.selectedOids.filter(id => id !== oid);
            } else {
                this.selectedOids = [...this.selectedOids, oid];
            }
        } else {
            // Single select - replace entire selection
            this.selectedOids = [oid];
        }
    }

    /**
     * Clear all selections
     */
    clearSelection() {
        this.selectedOids = [];
        this.currentStyles = {};
    }

    /**
     * Set hovered element
     * @param oid - The data-dev-id of the hovered element, or null to clear
     */
    hover(oid: string | null) {
        this.hoveredOid = oid;
    }

    // ============================================================================
    // Layer Tree Actions
    // ============================================================================

    /**
     * Update the layer tree from preload script
     * @param tree - New layer tree from DOM processing
     */
    updateLayerTree(tree: LayerNode[]) {
        this.layerTree = tree;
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
     * Get the primary (first) selected OID
     */
    get primarySelectedOid(): string | null {
        return this.selectedOids.length > 0 ? this.selectedOids[0] : null;
    }

    /**
     * Find a layer node by OID (recursive search)
     */
    findLayerNode(oid: string, nodes: LayerNode[] = this.layerTree): LayerNode | null {
        for (const node of nodes) {
            if (node.oid === oid) return node;
            const found = this.findLayerNode(oid, node.children);
            if (found) return found;
        }
        return null;
    }

    /**
     * Get selected layer nodes
     */
    get selectedNodes(): LayerNode[] {
        return this.selectedOids
            .map(oid => this.findLayerNode(oid))
            .filter((node): node is LayerNode => node !== null);
    }
}
