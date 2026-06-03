'use client';

import { useRef, useCallback, useMemo, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { observer } from 'mobx-react-lite';
import { useEditorEngine } from '@/stores';
import type { LayerNode } from '@/types/preload';
import {
    DndContext,
    DragOverlay,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    type DragStartEvent,
    type DragEndEvent,
} from '@dnd-kit/core';
import {
    useSortable,
    SortableContext,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

// ============================================================================
// Types
// ============================================================================

export interface FlatLayerNode extends LayerNode {
    depth: number;
    isExpanded: boolean;
    parentOid: string | null;
}

// ============================================================================
// SVG Icons — Framer-style
// ============================================================================

const IconComponent = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor">
        <path d="M2 2h5.5v5.5H2V2zm6.5 0H14v5.5H8.5V2zM2 8.5h5.5V14H2V8.5zm6.5 0H14V14H8.5V8.5z" fillRule="evenodd" />
    </svg>
);

const IconText = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor">
        <path d="M3 3.5A.5.5 0 013.5 3h9a.5.5 0 01.5.5v1a.5.5 0 01-1 0V4H8.5v8H10a.5.5 0 010 1H6a.5.5 0 010-1h1.5V4H4v.5a.5.5 0 01-1 0v-1z" />
    </svg>
);

const IconImage = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor">
        <path d="M2 3.5A1.5 1.5 0 013.5 2h9A1.5 1.5 0 0114 3.5v9a1.5 1.5 0 01-1.5 1.5h-9A1.5 1.5 0 012 12.5v-9zm1.5-.5a.5.5 0 00-.5.5v6.06l2.22-2.22a.75.75 0 011.06 0L9.5 10.56l1.72-1.72a.75.75 0 011.06 0l.72.72V3.5a.5.5 0 00-.5-.5h-9zM13 11.44l-1.97-1.97-1.72 1.72a.75.75 0 01-1.06 0L5 7.97 3 9.97v2.53a.5.5 0 00.5.5h9a.5.5 0 00.5-.5v-1.06zM5.5 6a1 1 0 100-2 1 1 0 000 2z" />
    </svg>
);

const IconButton = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor">
        <path d="M2 6.5A2.5 2.5 0 014.5 4h7A2.5 2.5 0 0114 6.5v3a2.5 2.5 0 01-2.5 2.5h-7A2.5 2.5 0 012 9.5v-3zm2.5-1.5A1.5 1.5 0 003 6.5v3A1.5 1.5 0 004.5 11h7A1.5 1.5 0 0013 9.5v-3A1.5 1.5 0 0011.5 5h-7z" />
    </svg>
);

const IconLink = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor">
        <path d="M6.354 5.354a.5.5 0 010-.708l2.5-2.5a3.5 3.5 0 014.95 4.95l-2.5 2.5a.5.5 0 01-.708-.708l2.5-2.5a2.5 2.5 0 00-3.536-3.536l-2.5 2.5a.5.5 0 01-.706.002zm3.292 5.292a.5.5 0 010 .708l-2.5 2.5a3.5 3.5 0 01-4.95-4.95l2.5-2.5a.5.5 0 11.708.708l-2.5 2.5a2.5 2.5 0 003.536 3.536l2.5-2.5a.5.5 0 01.706-.002zM5.904 9.596a.5.5 0 01.708 0L10.096 6.404a.5.5 0 01-.708-.708L5.904 8.888a.5.5 0 010 .708z" />
    </svg>
);

const IconContainer = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
        <rect x="2" y="2" width="12" height="12" rx="2.5" />
        <rect x="4.5" y="4.5" width="7" height="7" rx="1" strokeDasharray="2 1.5" />
    </svg>
);

const IconDiv = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
        <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" />
    </svg>
);

const getElementIcon = (tagName: string, isComponent: boolean) => {
    if (isComponent) return IconComponent;
    const tag = tagName.toLowerCase();
    if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'span', 'text', 'strong', 'em', 'label'].includes(tag)) return IconText;
    if (tag === 'img' || tag === 'svg' || tag === 'picture' || tag === 'video') return IconImage;
    if (['button', 'input', 'select', 'textarea'].includes(tag)) return IconButton;
    if (tag === 'a') return IconLink;
    if (['section', 'article', 'main', 'header', 'footer', 'nav', 'aside'].includes(tag)) return IconContainer;
    return IconDiv;
};

// ============================================================================
// Row Height
// ============================================================================

const ROW_HEIGHT = 30;

// ============================================================================
// SortableLayerRow — Framer-style row with rounded selection + padding
// ============================================================================

interface SortableLayerRowProps {
    node: FlatLayerNode;
    onToggleExpand: (oid: string) => void;
    isDragOverlay?: boolean;
    /** Only show selection highlight for the active frame */
    isActiveFrame?: boolean;
}

const SortableLayerRow = observer(({ node, onToggleExpand, isDragOverlay, isActiveFrame = true }: SortableLayerRowProps) => {
    const { selectionManager } = useEditorEngine();
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: node.domId });

    const isSelected = isActiveFrame && selectionManager.selectedOids.includes(node.oid);
    const isHovered = isActiveFrame && selectionManager.hoveredOid === node.oid;
    const hasChildren = node.children && node.children.length > 0;
    const isComponent = !!node.componentName;

    const Icon = getElementIcon(node.tagName, isComponent);

    const handleClick = useCallback((e: React.MouseEvent) => {
        e.stopPropagation();
        selectionManager.select(node.oid, e.shiftKey);
    }, [node.oid, selectionManager]);

    const handleDoubleClick = useCallback((e: React.MouseEvent) => {
        e.stopPropagation();
        onToggleExpand(node.oid);
    }, [node.oid, onToggleExpand]);

    const handleMouseEnter = useCallback(() => {
        selectionManager.hover(node.oid);
    }, [node.oid, selectionManager]);

    const handleMouseLeave = useCallback(() => {
        selectionManager.hover(null);
    }, [selectionManager]);

    const toggleExpand = useCallback((e: React.MouseEvent) => {
        e.stopPropagation();
        onToggleExpand(node.oid);
    }, [node.oid, onToggleExpand]);

    const tagName = node.tagName.toLowerCase();
    const displayName = node.componentName || tagName;
    const displayClass = node.className?.split(' ')[0]?.replace('.', '');

    const subtitle = node.componentName
        ? `\u00b7 ${tagName}`
        : displayClass
            ? `.${displayClass}`
            : '';

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
        height: `${ROW_HEIGHT}px`,
    };

    const indent = node.depth * 12 + 4;

    return (
        <div
            ref={setNodeRef}
            style={style}
            {...attributes}
            {...listeners}
            className="px-0.5"
            onClick={handleClick}
            onDoubleClick={handleDoubleClick}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
        >
            <div
                className={`
                    flex items-center cursor-default select-none h-full
                    transition-colors duration-100 rounded-lg
                    ${isDragOverlay
                        ? 'bg-[#0d99ff] text-white shadow-xl shadow-blue-500/30'
                        : isSelected
                            ? 'bg-[#0d99ff] text-white'
                            : isHovered
                                ? 'bg-white/[0.06] text-[#ccc]'
                                : 'text-[#999] hover:bg-white/[0.04] hover:text-[#bbb]'
                    }
                `}
            >
                {/* Indent + chevron area */}
                <div className="flex items-center shrink-0" style={{ width: `${indent + 16}px`, paddingLeft: `${indent}px` }}>
                    {hasChildren ? (
                        <button
                            onClick={toggleExpand}
                            className={`w-4 h-4 flex items-center justify-center rounded-sm
                                ${isSelected ? 'text-white/80 hover:text-white' : 'text-[#555] hover:text-[#888]'}
                            `}
                        >
                            <svg
                                className={`w-3 h-3 transition-transform duration-150 ${node.isExpanded ? 'rotate-90' : ''}`}
                                viewBox="0 0 16 16"
                                fill="currentColor"
                            >
                                <path d="M6 3.5l4.5 4.5L6 12.5V3.5z" />
                            </svg>
                        </button>
                    ) : (
                        <div className="w-4 h-4" />
                    )}
                </div>

                {/* Icon */}
                <Icon
                    className={`w-[14px] h-[14px] shrink-0 mr-1.5
                        ${isSelected ? 'text-white/90' : 'text-[#555]'}
                    `}
                />

                {/* Label */}
                <span className="truncate flex-1 text-[12px] leading-none pr-2">
                    <span className="font-medium">
                        {displayName}
                    </span>
                    {subtitle && (
                        <span className={`ml-1 text-[11px] ${isSelected ? 'text-white/50' : 'text-[#444]'}`}>
                            {subtitle}
                        </span>
                    )}
                </span>

                {/* Children count badge */}
                {hasChildren && !node.isExpanded && (
                    <span className={`text-[10px] mr-2 tabular-nums ${isSelected ? 'text-white/40' : 'text-[#333]'}`}>
                        {node.children.length}
                    </span>
                )}
            </div>
        </div>
    );
});

// ============================================================================
// VirtualLayerTree Component
// ============================================================================

interface VirtualLayerTreeProps {
    nodes: LayerNode[];
    expandedOids: Set<string>;
    onToggleExpand: (oid: string) => void;
    /** Extra depth offset for nesting under frame headers */
    baseDepth?: number;
    /** Whether this tree belongs to the active frame (controls selection highlight) */
    isActiveFrame?: boolean;
}

export const VirtualLayerTree = observer(({ nodes, expandedOids, onToggleExpand, baseDepth = 0, isActiveFrame = true }: VirtualLayerTreeProps) => {
    const parentRef = useRef<HTMLDivElement>(null);
    const { elementsManager } = useEditorEngine();
    const [activeId, setActiveId] = useState<string | null>(null);

    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: { distance: 5 },
        }),
        useSensor(KeyboardSensor)
    );

    const flatNodes = useMemo(() => {
        const result: FlatLayerNode[] = [];
        const flatten = (nodeList: LayerNode[], depth: number, parentOid: string | null) => {
            for (const node of nodeList) {
                const isExpanded = expandedOids.has(node.oid);
                result.push({ ...node, depth, isExpanded, parentOid });
                if (isExpanded && node.children && node.children.length > 0) {
                    flatten(node.children, depth + 1, node.oid);
                }
            }
        };
        flatten(nodes, baseDepth, null);
        return result;
    }, [nodes, expandedOids, baseDepth]);

    const sortedIds = useMemo(() => flatNodes.map(n => n.domId), [flatNodes]);

    const findNodeByDomId = useCallback((domId: string) => {
        return flatNodes.find(n => n.domId === domId);
    }, [flatNodes]);

    const handleDragStart = useCallback((event: DragStartEvent) => {
        setActiveId(event.active.id as string);
    }, []);

    const handleDragEnd = useCallback((event: DragEndEvent) => {
        const { active, over } = event;
        setActiveId(null);

        if (!over || active.id === over.id) return;

        const activeNode = findNodeByDomId(active.id as string);
        const overNode = findNodeByDomId(over.id as string);
        if (!activeNode || !overNode) return;

        let newParentOid = overNode.parentOid || overNode.oid;
        let newIndex = 0;

        if (activeNode.parentOid === overNode.parentOid) {
            newParentOid = activeNode.parentOid || '';
            const siblings = flatNodes.filter(n => n.parentOid === activeNode.parentOid);
            const overSiblingIndex = siblings.findIndex(n => n.domId === over.id);
            newIndex = overSiblingIndex >= 0 ? overSiblingIndex : siblings.length;
        }

        elementsManager.moveElement(activeNode.oid, newParentOid, newIndex);
    }, [flatNodes, findNodeByDomId, elementsManager]);

    const activeNode = activeId ? findNodeByDomId(activeId) : null;

    // Use fixed height based on item count (parent handles scrolling)
    const totalHeight = flatNodes.length * ROW_HEIGHT;

    const virtualizer = useVirtualizer({
        count: flatNodes.length,
        getScrollElement: () => parentRef.current,
        estimateSize: () => ROW_HEIGHT,
        overscan: 5,
    });

    if (flatNodes.length === 0) return null;

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
        >
            <div
                ref={parentRef}
                style={{ height: `${totalHeight}px` }}
                className="overflow-visible"
            >
                <SortableContext items={sortedIds} strategy={verticalListSortingStrategy}>
                    <div
                        style={{
                            height: `${virtualizer.getTotalSize()}px`,
                            position: 'relative',
                            width: '100%',
                        }}
                    >
                        {virtualizer.getVirtualItems().map(virtualItem => (
                            <div
                                key={flatNodes[virtualItem.index].domId || virtualItem.key}
                                style={{
                                    position: 'absolute',
                                    top: 0,
                                    left: 0,
                                    width: '100%',
                                    transform: `translateY(${virtualItem.start}px)`,
                                    height: `${virtualItem.size}px`,
                                }}
                            >
                                <SortableLayerRow
                                    node={flatNodes[virtualItem.index]}
                                    onToggleExpand={onToggleExpand}
                                    isActiveFrame={isActiveFrame}
                                />
                            </div>
                        ))}
                    </div>
                </SortableContext>
            </div>

            <DragOverlay>
                {activeNode && (
                    <SortableLayerRow
                        node={activeNode}
                        onToggleExpand={onToggleExpand}
                        isDragOverlay
                    />
                )}
            </DragOverlay>
        </DndContext>
    );
});

export default VirtualLayerTree;
