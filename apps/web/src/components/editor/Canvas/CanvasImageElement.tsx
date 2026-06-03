'use client';

import { observer } from 'mobx-react-lite';
import { useState, useCallback, useRef, useEffect } from 'react';
import { useCanvasStore } from '@/stores';
import type { CanvasImageData } from '@/types/editor';
import { API_URL } from '@/config/env';

type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw' | null;

interface CanvasImageElementProps {
    image: CanvasImageData;
    zoom: number;
}

const CanvasImageElement = observer(({ image, zoom }: CanvasImageElementProps) => {
    const canvasStore = useCanvasStore();
    const [isDragging, setIsDragging] = useState(false);
    const [resizing, setResizing] = useState<ResizeHandle>(null);
    const [showContextMenu, setShowContextMenu] = useState(false);
    const [contextMenuPos, setContextMenuPos] = useState({ x: 0, y: 0 });
    const containerRef = useRef<HTMLDivElement>(null);

    const isSelected = canvasStore.selectedCanvasImageId === image.id;
    const isHandTool = canvasStore.tool === 'hand';

    // Close context menu on outside click
    useEffect(() => {
        if (!showContextMenu) return;
        const handler = () => setShowContextMenu(false);
        window.addEventListener('click', handler);
        return () => window.removeEventListener('click', handler);
    }, [showContextMenu]);

    // ── Drag to move ──
    const handleDragStart = useCallback((e: React.MouseEvent) => {
        if (!isHandTool) {
            // Select on click for pointer tool
            e.stopPropagation();
            canvasStore.selectCanvasImage(image.id);
            return;
        }

        e.preventDefault();
        e.stopPropagation();
        setIsDragging(true);
        canvasStore.selectCanvasImage(image.id);

        const startX = e.clientX;
        const startY = e.clientY;
        const origX = image.x;
        const origY = image.y;

        const onMouseMove = (moveEvent: MouseEvent) => {
            const dx = (moveEvent.clientX - startX) / zoom;
            const dy = (moveEvent.clientY - startY) / zoom;
            canvasStore.moveCanvasImage(image.id, origX + dx, origY + dy);
        };

        const onMouseUp = () => {
            setIsDragging(false);
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onMouseUp);
        };

        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
    }, [isHandTool, zoom, image.id, image.x, image.y, canvasStore]);

    // ── Resize handles ──
    const handleResizeStart = useCallback((e: React.MouseEvent, handle: ResizeHandle) => {
        e.preventDefault();
        e.stopPropagation();
        if (!handle) return;

        setResizing(handle);

        const startX = e.clientX;
        const startY = e.clientY;
        const origW = image.width;
        const origH = image.height;
        const origImgX = image.x;
        const origImgY = image.y;
        const aspectRatio = origW / origH;

        const onMouseMove = (moveEvent: MouseEvent) => {
            let dx = (moveEvent.clientX - startX) / zoom;
            let dy = (moveEvent.clientY - startY) / zoom;

            let newW = origW;
            let newH = origH;
            let newX = origImgX;
            let newY = origImgY;

            if (handle.includes('e')) newW = origW + dx;
            if (handle.includes('w')) { newW = origW - dx; newX = origImgX + dx; }
            if (handle.includes('s')) newH = origH + dy;
            if (handle.includes('n')) { newH = origH - dy; newY = origImgY + dy; }

            // Corner handles: maintain aspect ratio
            if (handle.length === 2) {
                if (Math.abs(dx) > Math.abs(dy)) {
                    newH = newW / aspectRatio;
                } else {
                    newW = newH * aspectRatio;
                }
            }

            canvasStore.resizeCanvasImage(image.id, newW, newH);
            if (handle.includes('w') || handle.includes('n')) {
                canvasStore.moveCanvasImage(image.id, newX, newY);
            }
        };

        const onMouseUp = () => {
            setResizing(null);
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onMouseUp);
        };

        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
    }, [zoom, image, canvasStore]);

    // ── Context menu ──
    const handleContextMenu = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        canvasStore.selectCanvasImage(image.id);
        setContextMenuPos({ x: e.clientX, y: e.clientY });
        setShowContextMenu(true);
    }, [canvasStore, image.id]);

    const handleDelete = useCallback(() => {
        setShowContextMenu(false);
        canvasStore.removeCanvasImage(image.id);
    }, [canvasStore, image.id]);

    const handleAttachToChat = useCallback(async () => {
        setShowContextMenu(false);
        // Dispatch custom event that ChatPanel listens for
        const imageUrl = `${API_URL}${image.url}`;
        window.dispatchEvent(new CustomEvent('canvas-attach-image', {
            detail: { url: imageUrl, filename: image.filename },
        }));
    }, [image]);

    const imageUrl = `${API_URL}${image.url}`;

    const resizeHandles: ResizeHandle[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
    const handleCursors: Record<string, string> = {
        n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize',
        ne: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize', sw: 'nesw-resize',
    };
    const handlePositions: Record<string, React.CSSProperties> = {
        n:  { top: -4, left: '50%', transform: 'translateX(-50%)' },
        s:  { bottom: -4, left: '50%', transform: 'translateX(-50%)' },
        e:  { top: '50%', right: -4, transform: 'translateY(-50%)' },
        w:  { top: '50%', left: -4, transform: 'translateY(-50%)' },
        ne: { top: -4, right: -4 },
        nw: { top: -4, left: -4 },
        se: { bottom: -4, right: -4 },
        sw: { bottom: -4, left: -4 },
    };

    return (
        <>
            <div
                ref={containerRef}
                className="absolute group"
                style={{
                    left: image.x - image.width / 2,
                    top: image.y - image.height / 2,
                    width: image.width,
                    height: image.height,
                    cursor: isHandTool ? (isDragging ? 'grabbing' : 'grab') : 'pointer',
                    zIndex: isSelected ? 10 : 1,
                }}
                onMouseDown={handleDragStart}
                onContextMenu={handleContextMenu}
            >
                {/* Image */}
                <img
                    src={imageUrl}
                    alt={image.filename}
                    className="w-full h-full object-contain rounded-lg pointer-events-none select-none"
                    style={{
                        border: isSelected ? '2px solid #3b82f6' : '2px solid transparent',
                        boxShadow: isSelected ? '0 0 0 1px rgba(59, 130, 246, 0.3)' : 'none',
                    }}
                    draggable={false}
                />

                {/* Label */}
                <div
                    className="absolute -top-6 left-0 text-[11px] text-white/60 truncate max-w-[200px]"
                    style={{ pointerEvents: 'none' }}
                >
                    {image.filename}
                </div>

                {/* Resize handles (visible on select) */}
                {isSelected && resizeHandles.map(handle => (
                    <div
                        key={handle}
                        className="absolute w-2 h-2 bg-blue-500 border border-white rounded-sm"
                        style={{
                            ...handlePositions[handle!],
                            cursor: handleCursors[handle!],
                            zIndex: 20,
                        }}
                        onMouseDown={(e) => handleResizeStart(e, handle)}
                    />
                ))}
            </div>

            {/* Context Menu (portal-style, fixed position) */}
            {showContextMenu && (
                <div
                    className="fixed z-[9999] bg-[#1a1a1a] border border-[#333] rounded-lg shadow-xl py-1 min-w-[160px]"
                    style={{ top: contextMenuPos.y, left: contextMenuPos.x }}
                    onClick={(e) => e.stopPropagation()}
                >
                    <button
                        className="w-full px-3 py-1.5 text-left text-sm text-white hover:bg-[#2a2a2a] transition-colors"
                        onClick={handleAttachToChat}
                    >
                        Attach to Chat
                    </button>
                    <div className="h-px bg-[#333] my-0.5" />
                    <button
                        className="w-full px-3 py-1.5 text-left text-sm text-red-400 hover:bg-[#2a2a2a] transition-colors"
                        onClick={handleDelete}
                    >
                        Delete
                    </button>
                </div>
            )}
        </>
    );
});

export default CanvasImageElement;
