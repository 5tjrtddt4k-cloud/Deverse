import { makeAutoObservable, runInAction } from 'mobx';
import type { EditorEngine } from './EditorEngine';
import type { LayerNode, SerializableDOMRect } from '@/types/preload';
import { createAction } from '@/types/actions';

/**
 * ElementsManager - Manages layer tree and element mutations
 *
 * This manager tracks:
 * 1. layerTree - the DOM tree structure from preload
 * 2. text editing state
 * 
 * Selection and Drag logic have been moved to SelectionManager and DragManager.
 *
 * @see visual_editor_architecture.md Section 3.5
 */
export class ElementsManager {
    public readonly engine: EditorEngine;

    // ============================================================================
    // Observable State
    // ============================================================================

    /** Per-frame layer trees — each frame has its own tree with frame-specific rects */
    frameTrees: Map<string, LayerNode[]> = new Map();

    /**
     * Primary layer tree used by the Layers panel and node lookups.
     * Points to the active frame's tree (or the first available frame's tree).
     */
    layerTree: LayerNode[] = [];

    /** Text editing state (replaces window event bridge) */
    textEditState: TextEditState | null = null;

    constructor(engine: EditorEngine) {
        this.engine = engine;
        makeAutoObservable(this, {
            engine: false, // Don't make engine observable (it handles its own observability)
        });
    }

    // ============================================================================
    // Layer Tree Methods
    // ============================================================================

    /**
     * Update layer tree for a specific frame.
     * Each frame has its own tree with frame-specific rects.
     * The primary `layerTree` is set from the active frame's tree for
     * the Layers panel and other consumers that don't need per-frame data.
     *
     * @param tree - New layer tree from preload script
     * @param frameId - ID of the frame that produced this tree (optional for backward compat)
     */
    updateLayerTree(tree: LayerNode[], frameId?: string): void {
        runInAction(() => {
            if (frameId) {
                this.frameTrees.set(frameId, tree);
            }

            // Update the primary layerTree from the active frame or this frame
            const activeFrameId = this.engine.frameManager.activeFrameId;
            if (!frameId || frameId === activeFrameId) {
                this.layerTree = tree;
            } else if (this.layerTree.length === 0) {
                // If primary tree is empty, use whatever we get
                this.layerTree = tree;
            }
        });

        // Validate selection - remove OIDs that no longer exist in the tree
        const allOids = this.getAllOids(tree);

        // Delegate validation to SelectionManager
        this.engine.selectionManager?.validateAgainstTree(allOids);
    }

    /**
     * Get the layer tree for a specific frame.
     * Falls back to the primary layerTree if no per-frame tree exists.
     */
    getFrameTree(frameId: string): LayerNode[] {
        return this.frameTrees.get(frameId) ?? this.layerTree;
    }

    /**
     * Update a single element's rect in the layer tree.
     * Used for real-time overlay updates during inline editing.
     * 
     * @param oid - Element OID to update
     * @param rect - New bounding rect
     */
    updateElementRect(oid: string, rect: SerializableDOMRect, frameId?: string): void {
        const updateNodeRect = (nodes: LayerNode[]): boolean => {
            for (const node of nodes) {
                if (node.oid === oid) {
                    runInAction(() => {
                        node.rect = rect;
                    });
                    return true;
                }
                if (updateNodeRect(node.children)) return true;
            }
            return false;
        };

        // Update in the specific frame's tree if frameId provided
        if (frameId) {
            const frameTree = this.frameTrees.get(frameId);
            if (frameTree) updateNodeRect(frameTree);
        }

        // Always update primary tree too
        updateNodeRect(this.layerTree);
    }

    /**
     * Get all OIDs in tree (for validation)
     * @param nodes - Layer nodes to traverse
     * @returns Set of all OIDs in the tree
     */
    private getAllOids(nodes: LayerNode[]): Set<string> {
        const oids = new Set<string>();

        const traverse = (nodeList: LayerNode[]) => {
            for (const node of nodeList) {
                if (node.oid) {
                    oids.add(node.oid);
                }
                if (node.children && node.children.length > 0) {
                    traverse(node.children);
                }
            }
        };

        traverse(nodes);
        return oids;
    }

    // ============================================================================
    // Node Lookup Methods
    // ============================================================================

    /**
     * Find layer node by OID (recursive search)
     *
     * @param oid - Element OID to find
     * @param nodes - Nodes to search (defaults to layerTree)
     * @returns LayerNode if found, null otherwise
     */
    findNode(oid: string, nodes: LayerNode[] = this.layerTree): LayerNode | null {
        for (const node of nodes) {
            if (node.oid === oid) {
                return node;
            }
            if (node.children && node.children.length > 0) {
                const found = this.findNode(oid, node.children);
                if (found) {
                    return found;
                }
            }
        }
        return null;
    }

    /**
     * Find parent node for a given OID
     *
     * @param oid - Element OID to find parent for
     * @returns Parent LayerNode if found, null if oid is root or not found
     */
    findParentNode(oid: string): LayerNode | null {
        const searchParent = (
            nodes: LayerNode[],
            parent: LayerNode | null
        ): LayerNode | null => {
            for (const node of nodes) {
                if (node.oid === oid) {
                    return parent;
                }
                if (node.children && node.children.length > 0) {
                    const found = searchParent(node.children, node);
                    if (found !== null) {
                        return found;
                    }
                }
            }
            return null;
        };

        return searchParent(this.layerTree, null);
    }

    /**
     * Get ancestors (path from root to node)
     *
     * @param oid - Element OID to find ancestors for
     * @returns Array of ancestor OIDs from root to parent (not including the node itself)
     */
    getAncestors(oid: string): string[] {
        const ancestors: string[] = [];

        const findPath = (nodes: LayerNode[], path: string[]): boolean => {
            for (const node of nodes) {
                if (node.oid === oid) {
                    ancestors.push(...path);
                    return true;
                }
                if (node.children && node.children.length > 0) {
                    if (findPath(node.children, [...path, node.oid])) {
                        return true;
                    }
                }
            }
            return false;
        };

        findPath(this.layerTree, []);
        return ancestors;
    }

    // ============================================================================
    // Computed Properties
    // ============================================================================

    /**
     * Check if layer tree has been populated
     */
    get hasLayerTree(): boolean {
        return this.layerTree.length > 0;
    }

    /**
     * Get total count of elements in layer tree
     */
    get totalElementCount(): number {
        return this.getAllOids(this.layerTree).size;
    }

    // ============================================================================
    // Mutation Methods
    // ============================================================================

    /**
     * Check if connected to preload script via FrameManager
     */
    get isPreloadConnected(): boolean {
        return this.engine.frameManager.isConnected;
    }

    /**
     * Update an attribute for an element (e.g., className)
     * @param oid - Element OID
     * @param name - Attribute name
     * @param value - New value
     */
    async updateAttribute(oid: string, name: string, value: string): Promise<void> {
        const preload = this.engine.frameManager.getPreload();
        if (!preload) return;

        // Optimistic local update
        if (name === 'className') {
            const node = this.findNode(oid);
            if (node) {
                runInAction(() => {
                    node.className = value;
                });
            }
        }

        await preload.updateAttribute(oid, name, value);
    }

    /**
     * Update text content of an element
     * @param oid - Element OID
     * @param text - New text content
     */
    async updateText(oid: string, text: string): Promise<void> {
        const preload = this.engine.frameManager.getPreload();
        if (!preload) return;

        // Optimistic local update
        const node = this.findNode(oid);
        if (node) {
            runInAction(() => {
                node.textContent = text;
            });
        }

        await preload.updateTextContent(oid, text);
    }

    /**
     * Move an element to a new parent at a specific index
     * Used by both canvas drag-drop and layer panel reordering
     * 
     * @param oid - Element OID to move
     * @param newParentOid - Target parent OID
     * @param newIndex - Target index within parent's children
     */
    moveElement(oid: string, newParentOid: string, newIndex: number): void {
        // Find current position
        const currentParent = this.findParentNode(oid);
        if (!currentParent && this.layerTree.length === 0) {
            console.warn('[ElementsManager] Cannot move: element not found in tree');
            return;
        }

        const currentParentOid = currentParent?.oid || '';
        let currentIndex = -1;

        if (currentParent) {
            currentIndex = currentParent.children.findIndex(c => c.oid === oid);
        } else {
            // Root level element
            currentIndex = this.layerTree.findIndex(n => n.oid === oid);
        }

        // Skip if no actual change
        if (currentParentOid === newParentOid && currentIndex === newIndex) {
            console.log('[ElementsManager] Skip move: position unchanged');
            return;
        }

        // Create MoveAction
        const action = createAction({
            type: 'move' as const,
            targetOid: oid,
            filePath: '', // Will be enriched by ActionManager
            description: `Move element to index ${newIndex}`,
            before: {
                parentOid: currentParentOid,
                index: currentIndex
            },
            after: {
                parentOid: newParentOid,
                index: newIndex
            }
        });

        console.log('[ElementsManager] Moving element:', oid, 'from', currentParentOid, 'to', newParentOid, 'at', newIndex);

        // Record action (this triggers code transform + HMR)
        this.engine.actionManager.recordAction(action);
    }

    // ============================================================================
    // Text Edit Methods
    // ============================================================================

    /**
     * Start inline text editing for an element
     * Called by FrameManager when preload detects text edit trigger
     *
     * @param data - Text edit initialization data from preload
     */
    startTextEdit(data: TextEditData): void {
        runInAction(() => {
            this.textEditState = {
                isEditing: true,
                oid: data.oid,
                originalText: data.text,
                text: data.text,
                rect: data.rect,
                styles: data.styles ?? {
                    fontSize: '16px',
                    fontWeight: 'normal',
                    fontFamily: 'inherit',
                    color: 'inherit',
                    textAlign: 'left',
                    lineHeight: 'normal',
                },
            };
        });
        console.log('[ElementsManager] Text edit started:', data.oid);
    }

    /**
     * Update the text being edited (for controlled input)
     */
    updateEditText(text: string): void {
        if (!this.textEditState) return;
        runInAction(() => {
            this.textEditState!.text = text;
        });
    }

    /**
     * End text editing mode
     * Called when user saves or cancels text edit
     */
    endTextEdit(): void {
        runInAction(() => {
            this.textEditState = null;
        });
        console.log('[ElementsManager] Text edit ended');
    }

    /**
     * Check if text editing is currently active
     */
    get isTextEditing(): boolean {
        return this.textEditState?.isEditing ?? false;
    }
}

/**
 * State of text editing operation
 */
export interface TextEditState {
    isEditing: boolean;
    oid: string;
    originalText: string;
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
}

/**
 * Data passed when starting text edit
 */
export interface TextEditData {
    oid: string;
    text: string;
    rect: { left: number; top: number; width: number; height: number };
    styles?: {
        fontSize: string;
        fontWeight: string;
        fontFamily: string;
        color: string;
        textAlign: 'left' | 'center' | 'right';
        lineHeight: string;
    };
}
