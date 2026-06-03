'use client';

import { observer } from 'mobx-react-lite';
import { useEditorEngine } from '@/stores';

interface DragOverlayProps {
    zoom: number;
    panX: number;
    panY: number;
    frameOffset: { x: number; y: number };
}

export const DragOverlay = observer(({
    zoom,
    panX,
    panY,
    frameOffset
}: DragOverlayProps) => {
    const { elementsManager, dragManager } = useEditorEngine();
    const { dragState } = dragManager;

    if (!dragState.isDragging) return null;

    // Find drop target node for visual feedback
    const dropTargetNode = dragState.dropTarget
        ? elementsManager.findNode(dragState.dropTarget.parentOid)
        : null;

    const transformRect = (rect: DOMRect) => ({
        left: (rect.left + frameOffset.x) * zoom + panX,
        top: (rect.top + frameOffset.y) * zoom + panY,
        width: rect.width * zoom,
        height: rect.height * zoom,
    });

    return (
        <div className="absolute inset-0 pointer-events-none z-50">
            {/* Drop target highlight (backup for when iframe highlight doesn't show) */}
            {dropTargetNode?.rect && (
                <div
                    className="absolute border-2 border-dashed border-blue-400 rounded"
                    style={{
                        ...transformRect(dropTargetNode.rect as unknown as DOMRect), // Type assertion as SerializableDOMRect needs casting
                        backgroundColor: 'rgba(59, 130, 246, 0.1)',
                    }}
                />
            )}

            {/* Drag info tooltip */}
            {dragState.ghostPosition && (
                <div
                    className="absolute bg-gray-900 text-white text-xs px-2 py-1 rounded shadow-lg z-50"
                    style={{
                        left: dragState.ghostPosition.x * zoom + panX + 20,
                        top: dragState.ghostPosition.y * zoom + panY - 30,
                    }}
                >
                    {dragState.dropTarget
                        ? `Drop into ${dropTargetNode?.tagName ?? 'element'} at index ${dragState.dropTarget.index}`
                        : 'Drop here to reorder'
                    }
                </div>
            )}

            {/* Not-allowed zone indicator for invalid drops */}
            {dragState.isDragging && !dragState.dropTarget && dragState.ghostPosition && (
                <div
                    className="absolute w-6 h-6 flex items-center justify-center bg-red-500 text-white rounded-full shadow-md z-50"
                    style={{
                        left: dragState.ghostPosition.x * zoom + panX + 10,
                        top: dragState.ghostPosition.y * zoom + panY + 10,
                    }}
                >
                    ✕
                </div>
            )}
        </div>
    );
});

export default DragOverlay;
