'use client';

import { observer } from 'mobx-react-lite';
import { reaction } from 'mobx';
import { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import { useCanvasStore, useEditorStore, useEditorEngine } from '@/stores';
import PreviewFrame from './PreviewFrame';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import Toolbar from './Toolbar';
import { SelectionOverlay } from './Canvas/SelectionOverlay';
import CanvasImageElement from './Canvas/CanvasImageElement';
import DrawingLayer from './Canvas/DrawingLayer';
import SketchPromptModal from './Canvas/SketchPromptModal';
import { WriteProgressBar, ReconnectionOverlay } from './LoadingStates';
import { InformationCircleIcon } from '@heroicons/react/24/solid';

const Canvas = observer(() => {
    const canvasStore = useCanvasStore();
    const editorStore = useEditorStore();
    const editorEngine = useEditorEngine();
    const containerRef = useRef<HTMLDivElement>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
    const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
    const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const [isImageDragOver, setIsImageDragOver] = useState(false);
    const [isSelecting, setIsSelecting] = useState(false);
    const [selectionStart, setSelectionStart] = useState({ x: 0, y: 0 });
    const [selectionEnd, setSelectionEnd] = useState({ x: 0, y: 0 });
    const justSelectedRef = useRef(false);
    // Use ref for scroll state to avoid re-renders on every wheel event.
    // We apply the visual effect via CSS class on the container directly.
    const isScrollingRef = useRef(false);

    // Sync canvasStore.selectedFrameId when user clicks an element inside a frame.
    // frameManager.activeFrameId updates via onElementClicked; mirror it to canvasStore
    // so the frame header highlight and resize handles stay in sync.
    // We also read activeFrameClickCount because activeFrameId may already be set
    // to the correct value (from registration) — the counter ensures we still sync.
    const { frameManager } = editorEngine;
    const activeFrameId = frameManager.activeFrameId;
    const activeFrameClickCount = frameManager.activeFrameClickCount;
    useEffect(() => {
        if (activeFrameId) {
            canvasStore.selectFrame(activeFrameId);
        }
    }, [activeFrameId, activeFrameClickCount, canvasStore]);

    // Calculate content bounds (all frames)
    const contentBounds = useMemo(() => {
        if (canvasStore.frames.length === 0) return { minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, height: 0 };

        let totalWidth = 0;
        let maxHeight = 0;

        canvasStore.frames.forEach((frame, index) => {
            totalWidth += frame.width;
            if (index < canvasStore.frames.length - 1) totalWidth += 48;
            maxHeight = Math.max(maxHeight, frame.height);
        });

        return {
            minX: -totalWidth / 2,
            maxX: totalWidth / 2,
            minY: -maxHeight / 2 - 30,
            maxY: maxHeight / 2 + 30,
            width: totalWidth,
            height: maxHeight + 60,
        };
    }, [canvasStore.frames]);

    // Check if ALL frames are completely out of view
    const isOutOfView = useMemo(() => {
        if (!containerSize.width || !containerSize.height || canvasStore.frames.length === 0) return false;

        const zoom = canvasStore.zoom;
        const panX = canvasStore.panX;
        const panY = canvasStore.panY;

        const viewportHalfWidth = containerSize.width / 2 / zoom;
        const viewportHalfHeight = containerSize.height / 2 / zoom;

        const viewLeft = -panX / zoom - viewportHalfWidth;
        const viewRight = -panX / zoom + viewportHalfWidth;
        const viewTop = -panY / zoom - viewportHalfHeight;
        const viewBottom = -panY / zoom + viewportHalfHeight;

        // Check if ANY frame is at least partially visible
        for (const frame of canvasStore.frames) {
            const frameLeft = frame.x - frame.width / 2;
            const frameRight = frame.x + frame.width / 2;
            const frameTop = frame.y - frame.height / 2 - 60;
            const frameBottom = frame.y + frame.height / 2 + 30;

            const isVisible = !(frameRight < viewLeft || frameLeft > viewRight || frameBottom < viewTop || frameTop > viewBottom);

            if (isVisible) {
                return false; // At least one frame is visible, don't show popup
            }
        }

        return true; // All frames are out of view
    }, [canvasStore.zoom, canvasStore.panX, canvasStore.panY, containerSize, canvasStore.frames]);

    // Fit all content in view (dynamic zoom calculation)
    const centerContent = useCallback(() => {
        canvasStore.fitToContent(containerSize.width, containerSize.height);
    }, [canvasStore, containerSize]);

    // Handle wheel for zoom and pan — uses ref to avoid re-renders per event
    const handleWheel = useCallback((e: WheelEvent) => {
        // In interact mode, let events pass through to iframe
        if (editorStore.mode === 'interact') return;
        e.preventDefault();

        // Mark scrolling via ref + CSS class (no React re-render)
        if (!isScrollingRef.current) {
            isScrollingRef.current = true;
            containerRef.current?.setAttribute('data-scrolling', 'true');
        }

        // Clear existing timeout
        if (scrollTimeoutRef.current) {
            clearTimeout(scrollTimeoutRef.current);
        }

        // Clear scrolling state after 150ms of no scrolling
        scrollTimeoutRef.current = setTimeout(() => {
            isScrollingRef.current = false;
            containerRef.current?.removeAttribute('data-scrolling');
        }, 150);

        if (e.ctrlKey || e.metaKey) {
            // Pinch-to-zoom: scale factor based on actual deltaY magnitude
            // Trackpads send small deltas (~1-4), mouse wheels send larger (~100)
            // Clamp to prevent extreme jumps
            const sensitivity = 0.005;
            const clampedDelta = Math.max(-20, Math.min(20, e.deltaY));
            const factor = 1 - clampedDelta * sensitivity;
            canvasStore.setZoom(canvasStore.zoom * factor);
        } else {
            canvasStore.setPan(
                canvasStore.panX - e.deltaX,
                canvasStore.panY - e.deltaY
            );
        }
    }, [canvasStore, editorStore]);

    // Handle mouse down for panning and selection
    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        if (editorStore.mode === 'interact') return;
        if (canvasStore.tool === 'hand' || e.button === 1) {
            setIsDragging(true);
            setDragStart({ x: e.clientX - canvasStore.panX, y: e.clientY - canvasStore.panY });
        } else if (canvasStore.tool === 'pointer' && e.button === 0) {
            const container = containerRef.current;
            if (!container) return;
            const rect = container.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            setIsSelecting(true);
            setSelectionStart({ x, y });
            setSelectionEnd({ x, y });
        }
    }, [canvasStore, editorStore]);

    // Handle mouse move for panning and selection
    const handleMouseMove = useCallback((e: React.MouseEvent) => {
        if (isDragging) {
            canvasStore.setPan(e.clientX - dragStart.x, e.clientY - dragStart.y);
        } else if (isSelecting) {
            const container = containerRef.current;
            if (!container) return;
            const rect = container.getBoundingClientRect();
            setSelectionEnd({ x: e.clientX - rect.left, y: e.clientY - rect.top });
        }
    }, [isDragging, isSelecting, dragStart, canvasStore]);

    // Handle mouse up — finalize pan or selection
    const handleMouseUp = useCallback(() => {
        setIsDragging(false);
        if (isSelecting) {
            const dx = Math.abs(selectionEnd.x - selectionStart.x);
            const dy = Math.abs(selectionEnd.y - selectionStart.y);
            if (dx > 5 || dy > 5) {
                const toCanvas = (sx: number, sy: number) => ({
                    x: (sx - containerSize.width / 2 - canvasStore.panX) / canvasStore.zoom,
                    y: (sy - containerSize.height / 2 - canvasStore.panY) / canvasStore.zoom,
                });
                const s = toCanvas(selectionStart.x, selectionStart.y);
                const end = toCanvas(selectionEnd.x, selectionEnd.y);
                const minX = Math.min(s.x, end.x);
                const maxX = Math.max(s.x, end.x);
                const minY = Math.min(s.y, end.y);
                const maxY = Math.max(s.y, end.y);

                const selected: { type: 'stroke' | 'image'; id: string }[] = [];

                for (const stroke of canvasStore.drawingStrokes) {
                    if (stroke.type === 'path' && stroke.points) {
                        if (stroke.points.some(pt => pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY)) {
                            selected.push({ type: 'stroke', id: stroke.id });
                        }
                    } else if (stroke.type === 'rect' && stroke.bounds) {
                        const b = stroke.bounds;
                        if (b.x + b.w >= minX && b.x <= maxX && b.y + b.h >= minY && b.y <= maxY) {
                            selected.push({ type: 'stroke', id: stroke.id });
                        }
                    }
                }

                for (const img of canvasStore.canvasImages) {
                    const iL = img.x - img.width / 2, iR = img.x + img.width / 2;
                    const iT = img.y - img.height / 2, iB = img.y + img.height / 2;
                    if (iR >= minX && iL <= maxX && iB >= minY && iT <= maxY) {
                        selected.push({ type: 'image', id: img.id });
                    }
                }

                if (selected.length > 0) {
                    canvasStore.selectCanvasElements(selected);
                    justSelectedRef.current = true;
                }
            }
            setIsSelecting(false);
        }
    }, [isSelecting, selectionStart, selectionEnd, containerSize, canvasStore]);

    // Add wheel listener
    useEffect(() => {
        const container = containerRef.current;
        if (container) {
            container.addEventListener('wheel', handleWheel, { passive: false });
            return () => container.removeEventListener('wheel', handleWheel);
        }
    }, [handleWheel]);

    // Track container size
    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const observer = new ResizeObserver((entries) => {
            for (const entry of entries) {
                setContainerSize({
                    width: entry.contentRect.width,
                    height: entry.contentRect.height,
                });
            }
        });

        observer.observe(container);
        return () => observer.disconnect();
    }, []);

    // Cleanup timeout on unmount
    useEffect(() => {
        return () => {
            if (scrollTimeoutRef.current) {
                clearTimeout(scrollTimeoutRef.current);
            }
        };
    }, []);

    // ── Clipboard paste (Ctrl+V image) ──
    useEffect(() => {
        const handlePaste = (e: ClipboardEvent) => {
            // Don't intercept if user is typing in an input
            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
            if (editorStore.mode !== 'design') return;

            const items = e.clipboardData?.items;
            if (!items) return;

            const files: File[] = [];
            for (const item of Array.from(items)) {
                if (item.type.startsWith('image/')) {
                    const file = item.getAsFile();
                    if (file) files.push(file);
                }
            }

            if (files.length === 0) return;
            e.preventDefault();

            // Place at current viewport center (canvas-space)
            const centerX = (0 - canvasStore.panX) / canvasStore.zoom;
            const centerY = (0 - canvasStore.panY) / canvasStore.zoom;

            files.forEach((file, idx) => {
                canvasStore.addCanvasImage(file, {
                    x: centerX + idx * 50,
                    y: centerY + idx * 50,
                });
            });
        };

        window.addEventListener('paste', handlePaste);
        return () => window.removeEventListener('paste', handlePaste);
    }, [editorStore, canvasStore]);

    // ── Image drag-and-drop onto canvas ──
    const handleDragOver = useCallback((e: React.DragEvent) => {
        if (editorStore.mode !== 'design') return;
        const hasFiles = e.dataTransfer.types.includes('Files');
        if (!hasFiles) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        setIsImageDragOver(true);
    }, [editorStore]);

    const handleDragLeave = useCallback((e: React.DragEvent) => {
        // Only clear if leaving the container itself
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsImageDragOver(false);
    }, []);

    const handleDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsImageDragOver(false);
        if (editorStore.mode !== 'design') return;

        const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
        if (files.length === 0) return;

        // Convert screen coords to canvas coords
        const container = containerRef.current;
        if (!container) return;
        const rect = container.getBoundingClientRect();
        const screenX = e.clientX - rect.left - rect.width / 2;
        const screenY = e.clientY - rect.top - rect.height / 2;
        const canvasX = (screenX - canvasStore.panX) / canvasStore.zoom;
        const canvasY = (screenY - canvasStore.panY) / canvasStore.zoom;

        // Upload each file, offset positions so they don't stack
        files.forEach((file, idx) => {
            canvasStore.addCanvasImage(file, {
                x: canvasX + idx * 50,
                y: canvasY + idx * 50,
            });
        });
    }, [canvasStore, editorStore]);

    const isCodeMode = editorStore.mode === 'code';
    const isInteractMode = editorStore.mode === 'interact';

    // Sync interact mode to all preloads when mode changes
    useEffect(() => {
        const dispose = reaction(
            () => editorStore.mode,
            (mode) => {
                frameManager.setInteractMode(mode === 'interact');
                // Clear selection when entering interact mode
                if (mode === 'interact') {
                    editorEngine.selectionManager.clearSelection();
                }
            },
            { fireImmediately: true }
        );
        return dispose;
    }, [editorStore, frameManager, editorEngine]);

    // isPanning: drag state is React state, scroll state is handled via data-attribute
    const isPanning = isDragging;

    // In interact mode, pick the active frame (or first frame) for full-viewport preview
    const interactFrame = isInteractMode
        ? canvasStore.frames.find(f => f.id === frameManager.activeFrameId) || canvasStore.frames[0]
        : null;

    // ── INTERACT MODE: full-viewport single iframe ──
    if (isInteractMode && interactFrame) {
        return (
            <div
                ref={containerRef}
                className="absolute inset-0 overflow-hidden flex items-start justify-center bg-[#1a1a1a]"
                data-canvas-container
            >
                <WriteProgressBar />
                <div className="relative h-full" style={{ width: interactFrame.width }}>
                    <ErrorBoundary>
                        <PreviewFrame
                            frame={{ ...interactFrame, x: 0, y: 0 }}
                            isSelected={true}
                            isPanning={false}
                        />
                    </ErrorBoundary>
                </div>
                <ReconnectionOverlay />
            </div>
        );
    }

    // ── DESIGN MODE: multi-frame canvas with zoom/pan ──
    return (
        <div
            ref={containerRef}
            className="absolute inset-0 overflow-hidden"
            data-canvas-container
            style={{
                backgroundColor: canvasStore.backgroundColor,
                visibility: isCodeMode ? 'hidden' : 'visible',
                pointerEvents: isCodeMode ? 'none' : 'auto',
            }}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={(e) => {
                if (justSelectedRef.current) {
                    justSelectedRef.current = false;
                    return;
                }
                if (e.target === containerRef.current || (e.target as HTMLElement).getAttribute('data-canvas-container')) {
                    canvasStore.selectFrame('');
                    canvasStore.selectCanvasImage(null);
                    canvasStore.setTool('pointer');
                    canvasStore.clearCanvasSelection();
                    editorEngine.selectionManager.clearSelection();
                }
            }}
        >
            <WriteProgressBar />
            <div
                className="absolute"
                style={{
                    left: '50%',
                    top: '50%',
                    transform: `translate(-50%, -50%) translate(${canvasStore.panX}px, ${canvasStore.panY}px) scale(${canvasStore.zoom})`,
                    transformOrigin: 'center center',
                    cursor: canvasStore.tool === 'hand' ? (isDragging ? 'grabbing' : 'grab') : 'default',
                }}
            >
                <div className="relative">
                    {/* Preview frames */}
                    {canvasStore.frames.map((frame) => {
                        const zoom = canvasStore.zoom;
                        const panX = canvasStore.panX;
                        const panY = canvasStore.panY;
                        const viewportHalfWidth = containerSize.width / 2 / zoom;
                        const viewportHalfHeight = containerSize.height / 2 / zoom;

                        const viewLeft = -panX / zoom - viewportHalfWidth;
                        const viewRight = -panX / zoom + viewportHalfWidth;
                        const viewTop = -panY / zoom - viewportHalfHeight;
                        const viewBottom = -panY / zoom + viewportHalfHeight;

                        const frameLeft = frame.x - frame.width / 2;
                        const frameRight = frame.x + frame.width / 2;
                        const frameTop = frame.y - frame.height / 2 - 32;
                        const frameBottom = frame.y + frame.height / 2;

                        const buffer = 100;
                        const isVisible = !(
                            frameRight < viewLeft - buffer ||
                            frameLeft > viewRight + buffer ||
                            frameBottom < viewTop - buffer ||
                            frameTop > viewBottom + buffer
                        );

                        if (!isVisible) return null;

                        return (
                            <div
                                key={frame.id}
                                className="absolute"
                                style={{
                                    left: frame.x - frame.width / 2,
                                    top: frame.y - frame.height / 2 - 32,
                                }}
                            >
                                <ErrorBoundary>
                                    <PreviewFrame
                                        frame={frame}
                                        isSelected={canvasStore.selectedFrameId === frame.id}
                                        isPanning={isPanning}
                                    />
                                </ErrorBoundary>
                                <SelectionOverlay
                                    frameId={frame.id}
                                    frameOffset={{
                                        x: frame.x - frame.width / 2,
                                        y: frame.y - frame.height / 2 - 32
                                    }}
                                />
                            </div>
                        );
                    })}

                    {/* Canvas reference images */}
                    {canvasStore.canvasImages.map((img) => (
                        <CanvasImageElement
                            key={img.id}
                            image={img}
                            zoom={canvasStore.zoom}
                        />
                    ))}
                </div>

            </div>

            {/* Image drop overlay */}
            {isImageDragOver && (
                <div className="absolute inset-0 bg-blue-500/10 border-2 border-dashed border-blue-400 rounded-lg z-50 flex items-center justify-center pointer-events-none">
                    <div className="bg-[#1a1a1a]/90 text-white px-6 py-3 rounded-xl text-sm font-medium">
                        Drop image on canvas
                    </div>
                </div>
            )}

            {isOutOfView && (
                <div className="absolute bottom-20 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-2 bg-[#1a1a1a] border border-[#333] rounded-full shadow-lg z-10">
                    <InformationCircleIcon className="w-5 h-5 text-blue-400" />
                    <span className="text-white text-sm">Your content is out of view</span>
                    <button
                        onClick={centerContent}
                        className="ml-2 px-3 py-1 bg-white/10 hover:bg-white/20 text-white text-sm rounded-md transition-colors"
                    >
                        Show
                    </button>
                </div>
            )}

            {/* Drawing layer — always renders strokes, only intercepts events when drawing tool active */}
            {(canvasStore.isDrawingToolActive || canvasStore.drawingStrokes.length > 0) && (
                <DrawingLayer
                    zoom={canvasStore.zoom}
                    panX={canvasStore.panX}
                    panY={canvasStore.panY}
                    tool={canvasStore.tool}
                    strokes={canvasStore.drawingStrokes}
                    onStrokeComplete={(stroke) => canvasStore.addStroke(stroke)}
                    onStrokeRemove={(id) => canvasStore.removeStroke(id)}
                    onToolDeactivate={() => canvasStore.setTool('pointer')}
                    containerSize={containerSize}
                />
            )}

            <Toolbar />

            {/* Selection rectangle overlay */}
            {isSelecting && (
                <div
                    className="absolute border border-blue-400/60 bg-blue-500/10 pointer-events-none"
                    style={{
                        left: Math.min(selectionStart.x, selectionEnd.x),
                        top: Math.min(selectionStart.y, selectionEnd.y),
                        width: Math.abs(selectionEnd.x - selectionStart.x),
                        height: Math.abs(selectionEnd.y - selectionStart.y),
                        zIndex: 35,
                    }}
                />
            )}

            <ReconnectionOverlay />
            <SketchPromptModal />
        </div>
    );
});

export default Canvas;
