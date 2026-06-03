'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import { observer } from 'mobx-react-lite';
import { useEditorEngine, useCanvasStore } from '@/stores';
import type { LayerNode } from '@/types/preload';
import { VirtualLayerTree } from './VirtualLayerTree';

function countNodes(nodes: LayerNode[]): number {
    let count = 0;
    for (const node of nodes) {
        count++;
        if (node.children) count += countNodes(node.children);
    }
    return count;
}

function getDefaultExpandedOids(nodes: LayerNode[], maxDepth: number = 2): Set<string> {
    const expanded = new Set<string>();
    const traverse = (nodeList: LayerNode[], depth: number) => {
        if (depth >= maxDepth) return;
        for (const node of nodeList) {
            if (node.children && node.children.length > 0) {
                expanded.add(node.oid);
                traverse(node.children, depth + 1);
            }
        }
    };
    traverse(nodes, 0);
    return expanded;
}

/** Collect default expanded OIDs across all frame trees */
function getDefaultExpandedOidsMulti(frameTrees: Map<string, LayerNode[]>): Set<string> {
    const expanded = new Set<string>();
    for (const tree of frameTrees.values()) {
        for (const oid of getDefaultExpandedOids(tree)) {
            expanded.add(oid);
        }
    }
    return expanded;
}

const LayersPanel = observer(() => {
    const { elementsManager, frameManager, selectionManager } = useEditorEngine();
    const canvasStore = useCanvasStore();
    const { frameTrees, layerTree } = elementsManager;
    const canvasFrames = canvasStore.frames;

    // Expanded state — shared across all frame trees
    const [expandedOids, setExpandedOids] = useState<Set<string>>(() => {
        if (frameTrees.size > 0) return getDefaultExpandedOidsMulti(frameTrees);
        return getDefaultExpandedOids(layerTree);
    });

    // Collapsed frame headers
    const [collapsedFrames, setCollapsedFrames] = useState<Set<string>>(new Set());

    useEffect(() => {
        if ((frameTrees.size > 0 || layerTree.length > 0) && expandedOids.size === 0) {
            if (frameTrees.size > 0) {
                setExpandedOids(getDefaultExpandedOidsMulti(frameTrees));
            } else {
                setExpandedOids(getDefaultExpandedOids(layerTree));
            }
        }
    }, [frameTrees, layerTree, expandedOids.size]);

    // Auto-expand ancestors when selection changes (e.g. clicking on canvas)
    useEffect(() => {
        const selected = selectionManager.selectedOids;
        if (selected.length === 0) return;

        const toExpand = new Set<string>();
        for (const oid of selected) {
            for (const ancestor of elementsManager.getAncestors(oid)) {
                if (!expandedOids.has(ancestor)) {
                    toExpand.add(ancestor);
                }
            }
        }

        if (toExpand.size > 0) {
            setExpandedOids(prev => {
                const next = new Set(prev);
                for (const oid of toExpand) next.add(oid);
                return next;
            });
        }
    }, [selectionManager.selectedOids, elementsManager, expandedOids]);

    const handleToggleExpand = useCallback((oid: string) => {
        setExpandedOids(prev => {
            const next = new Set(prev);
            if (next.has(oid)) next.delete(oid);
            else next.add(oid);
            return next;
        });
    }, []);

    const handleToggleFrame = useCallback((frameId: string) => {
        setCollapsedFrames(prev => {
            const next = new Set(prev);
            if (next.has(frameId)) next.delete(frameId);
            else next.add(frameId);
            return next;
        });
    }, []);

    // Build frame sections: match canvas frames to their layer trees
    const frameSections = useMemo(() => {
        const sections: { id: string; name: string; width: number; height: number; tree: LayerNode[]; isActive: boolean }[] = [];

        for (const frame of canvasFrames) {
            const tree = frameTrees.get(frame.id) ?? [];
            sections.push({
                id: frame.id,
                name: frame.name,
                width: frame.width,
                height: frame.height,
                tree,
                isActive: frame.id === frameManager.activeFrameId,
            });
        }

        // Fallback: if no canvas frames but we have a layer tree, show it as a single section
        if (sections.length === 0 && layerTree.length > 0) {
            sections.push({
                id: '__default',
                name: 'Page',
                width: 0,
                height: 0,
                tree: layerTree,
                isActive: true,
            });
        }

        return sections;
    }, [canvasFrames, frameTrees, layerTree, frameManager.activeFrameId]);

    const totalNodes = useMemo(() => {
        let total = 0;
        for (const s of frameSections) total += countNodes(s.tree);
        return total;
    }, [frameSections]);

    // Empty state
    if (frameSections.length === 0 || (frameSections.every(s => s.tree.length === 0))) {
        return (
            <div className="flex flex-col items-center justify-center h-full text-[#444] p-6 text-center">
                <svg className="w-10 h-10 mb-3 text-[#333]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6z" />
                    <path d="M3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25z" />
                    <path d="M13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6z" />
                    <path d="M13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25a2.25 2.25 0 01-2.25-2.25v-2.25z" />
                </svg>
                <p className="text-[11px] font-medium text-[#555]">No layers found</p>
                <p className="text-[10px] mt-1 text-[#3a3a3a]">Connect the preview to see elements</p>
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col bg-[#181818]">
            {/* Header */}
            <div className="h-9 flex items-center px-3 border-b border-[#222] shrink-0">
                <span className="text-[11px] font-semibold text-[#666] uppercase tracking-widest">Layers</span>
                <span className="ml-auto text-[10px] text-[#444] tabular-nums">
                    {totalNodes}
                </span>
            </div>

            {/* Frame sections */}
            <div className="flex-1 overflow-auto custom-scrollbar">
                {frameSections.map((section) => {
                    const isCollapsed = collapsedFrames.has(section.id);

                    return (
                        <div key={section.id}>
                            {/* Frame header */}
                            <button
                                onClick={() => handleToggleFrame(section.id)}
                                className={`
                                    w-full flex items-center gap-2 px-3 py-1.5 text-left
                                    transition-colors duration-75
                                    ${section.isActive
                                        ? 'text-[#ccc]'
                                        : 'text-[#666] hover:text-[#999]'
                                    }
                                `}
                            >
                                {/* Chevron */}
                                <svg
                                    className={`w-3 h-3 transition-transform duration-150 shrink-0 text-[#555] ${isCollapsed ? '' : 'rotate-90'}`}
                                    viewBox="0 0 16 16"
                                    fill="currentColor"
                                >
                                    <path d="M6 3.5l4.5 4.5L6 12.5V3.5z" />
                                </svg>

                                {/* Frame icon */}
                                <svg className="w-[14px] h-[14px] shrink-0 text-[#0d99ff]" viewBox="0 0 16 16" fill="currentColor">
                                    <rect x="1.5" y="1.5" width="13" height="13" rx="2.5" fillOpacity="0.2" stroke="currentColor" strokeWidth="1" fill="currentColor" />
                                </svg>

                                {/* Frame name */}
                                <span className="text-[12px] font-medium truncate flex-1">
                                    {section.name}
                                </span>

                                {/* Dimensions / Primary badge */}
                                {section.isActive ? (
                                    <span className="text-[10px] text-[#0d99ff] font-medium shrink-0">Primary</span>
                                ) : section.width > 0 ? (
                                    <span className="text-[10px] text-[#444] tabular-nums shrink-0">
                                        {section.width} &mdash; {section.height}
                                    </span>
                                ) : null}
                            </button>

                            {/* Frame tree */}
                            {!isCollapsed && section.tree.length > 0 && (
                                <div className="pb-1">
                                    <VirtualLayerTree
                                        nodes={section.tree}
                                        expandedOids={expandedOids}
                                        onToggleExpand={handleToggleExpand}
                                        baseDepth={0}
                                        isActiveFrame={section.isActive}
                                    />
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
});

export default LayersPanel;
