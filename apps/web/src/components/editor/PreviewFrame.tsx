'use client';

import { observer } from 'mobx-react-lite';
import { useState, useCallback, useEffect } from 'react';
import { useProjectStore, useCanvasStore, useEditorStore, useEditorEngine, useChatStore } from '@/stores';
import { toast } from 'sonner';
import FrameHeader from './FrameHeader';
import Frame from './Canvas/Frame';
import type { PreviewFrame as PreviewFrameType } from '@/stores/CanvasStore';

type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw' | null;

interface PreviewFrameProps {
    frame: PreviewFrameType;
    isSelected: boolean;
    isPanning?: boolean;
}

const PreviewFrame = observer(({ frame, isSelected, isPanning = false }: PreviewFrameProps) => {
    const projectStore = useProjectStore();
    const canvasStore = useCanvasStore();
    const editorStore = useEditorStore();
    const chatStore = useChatStore();
    const { frameManager } = useEditorEngine();
    const [isLoading, setIsLoading] = useState(true);
    const [iframeKey, setIframeKey] = useState(0);
    const [resizing, setResizing] = useState<ResizeHandle>(null);
    const [isDragging, setIsDragging] = useState(false);

    const isInteractive = editorStore.mode === 'interact';
    // Combine all scrolling states
    const isFrameScrolling = frameManager?.isScrolling || false;
    const previewUrl = projectStore.previewUrl;

    // Visual editing is disabled when frontend agent is generating code (HMR would break Penpal)
    const isVisualEditingDisabled = !chatStore.isVisualEditingAllowed;

    // Sync AI generation state to FrameManager for error grace period + batch writes
    useEffect(() => {
        frameManager?.setAiGenerating(isVisualEditingDisabled);
        // Gap 1: batch all file writes during AI generation so N agent file writes
        // produce a single HMR cycle instead of N separate reloads.
        const codeManager = frameManager?.engine?.codeManager;
        if (isVisualEditingDisabled) {
            codeManager?.beginBatch();
        } else {
            codeManager?.commitBatch();
        }
    }, [frameManager, isVisualEditingDisabled]);

    // Header visibility (hides during panning, resizing, dragging, and interact mode)
    const headerVisible = !isPanning && !resizing && !isDragging && !isInteractive;

    const handleLoad = () => setIsLoading(false);
    const handleRetry = () => { setIframeKey(prev => prev + 1); setIsLoading(true); };
    const handleOpenInNewTab = () => previewUrl && window.open(previewUrl, '_blank');
    const handleRestartServer = useCallback(async () => {
        const projectId = projectStore.project?.id;
        if (!projectId) return;
        try {
            await projectStore.restartFrontendServer(projectId);
            toast.success('Dev server is restarting...');
            // Auto-refresh the iframe after a short delay
            setTimeout(() => { setIframeKey(prev => prev + 1); setIsLoading(true); }, 3000);
        } catch {
            toast.error('Failed to restart server');
        }
    }, [projectStore]);
    const handleSelect = (e: React.MouseEvent) => {
        e.stopPropagation();
        canvasStore.selectFrame(frame.id);
    };
    const handleRemove = () => canvasStore.removeFrame(frame.id);

    // Check if hand tool is selected
    const isHandTool = canvasStore.tool === 'hand';

    // Frame drag handler - move individual frame (only with hand tool)
    const handleFrameDragStart = useCallback((e: React.MouseEvent) => {
        // Only allow frame dragging with hand tool, not pointer
        if (isInteractive || !isHandTool) return;

        e.preventDefault();
        e.stopPropagation();

        setIsDragging(true);
        canvasStore.selectFrame(frame.id);

        const startX = e.clientX;
        const startY = e.clientY;
        const startFrameX = frame.x;
        const startFrameY = frame.y;

        const handleMouseMove = (e: MouseEvent) => {
            const dx = (e.clientX - startX) / canvasStore.zoom;
            const dy = (e.clientY - startY) / canvasStore.zoom;

            canvasStore.moveFrame(frame.id, startFrameX + dx, startFrameY + dy);
        };

        const handleMouseUp = () => {
            setIsDragging(false);
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
    }, [canvasStore, frame.id, frame.x, frame.y, isInteractive, isHandTool]);

    // Resize handlers
    const handleResizeStart = useCallback((e: React.MouseEvent, handle: ResizeHandle) => {
        e.preventDefault();
        e.stopPropagation();
        setResizing(handle);

        const startX = e.clientX;
        const startY = e.clientY;
        const startWidth = frame.width;
        const startHeight = frame.height;

        const handleMouseMove = (e: MouseEvent) => {
            const dx = (e.clientX - startX) / canvasStore.zoom;
            const dy = (e.clientY - startY) / canvasStore.zoom;

            let newWidth = startWidth;
            let newHeight = startHeight;

            if (handle?.includes('e')) newWidth = startWidth + dx;
            if (handle?.includes('w')) newWidth = startWidth - dx;
            if (handle?.includes('s')) newHeight = startHeight + dy;
            if (handle?.includes('n')) newHeight = startHeight - dy;

            canvasStore.resizeFrame(frame.id, newWidth, newHeight);
        };

        const handleMouseUp = () => {
            setResizing(null);
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
            // Re-process DOM for all frames after resize to refresh element rects
            // Small delay to let the iframe reflow at the new viewport size
            setTimeout(() => {
                frameManager.refreshAllFrameRects();
            }, 300);
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
    }, [canvasStore, frame.id, frame.width, frame.height, frameManager]);

    const handleStyle = `absolute z-20 ${isSelected ? 'bg-blue-500' : 'bg-transparent hover:bg-blue-500/50'}`;

    // ── INTERACT MODE: plain iframe (no Penpal/preload) with Framer-style handles ──
    if (isInteractive) {
        return (
            <div className="relative h-full" style={{ width: frame.width }}>
                {/* Left resize handle — small centered bar with gap */}
                <div
                    className="absolute z-30 cursor-ew-resize"
                    style={{ left: -20, top: 0, bottom: 0, width: 16 }}
                    onMouseDown={(e) => handleResizeStart(e, 'w')}
                >
                    <div
                        className={`absolute left-[6px] top-1/2 -translate-y-1/2 w-[4px] h-[40px] rounded-full transition-colors cursor-ew-resize ${resizing === 'w' ? 'bg-blue-500' : 'bg-[#555] hover:bg-blue-500'}`}
                    />
                </div>

                {/* Right resize handle — small centered bar with gap */}
                <div
                    className="absolute z-30 cursor-ew-resize"
                    style={{ right: -20, top: 0, bottom: 0, width: 16 }}
                    onMouseDown={(e) => handleResizeStart(e, 'e')}
                >
                    <div
                        className={`absolute right-[6px] top-1/2 -translate-y-1/2 w-[4px] h-[40px] rounded-full transition-colors cursor-ew-resize ${resizing === 'e' ? 'bg-blue-500' : 'bg-[#555] hover:bg-blue-500'}`}
                    />
                </div>

                {/* Bottom resize handle — small centered bar with gap */}
                <div
                    className="absolute z-30 cursor-ns-resize"
                    style={{ bottom: -20, left: 0, right: 0, height: 16 }}
                    onMouseDown={(e) => handleResizeStart(e, 's')}
                >
                    <div
                        className={`absolute bottom-[6px] left-1/2 -translate-x-1/2 h-[4px] w-[40px] rounded-full transition-colors cursor-ns-resize ${resizing === 's' ? 'bg-blue-500' : 'bg-[#555] hover:bg-blue-500'}`}
                    />
                </div>

                {/* Preview container — plain iframe, no Penpal */}
                <div className="w-full h-full bg-white overflow-hidden">
                    {!previewUrl ? (
                        <div className="h-full flex flex-col items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100">
                            <p className="text-gray-600 text-lg mb-2">Preview will appear here</p>
                            <p className="text-gray-400 text-sm">Waiting for the dev server...</p>
                        </div>
                    ) : (
                        <>
                            {isLoading && (
                                <div className="absolute inset-0 flex items-center justify-center bg-gray-50 z-10">
                                    <div className="flex flex-col items-center gap-3">
                                        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                                        <p className="text-gray-500 text-sm">Loading preview...</p>
                                    </div>
                                </div>
                            )}
                            <iframe
                                key={`interact-${iframeKey}`}
                                src={previewUrl}
                                className="w-full h-full border-0"
                                onLoad={handleLoad}
                                style={{ pointerEvents: resizing ? 'none' : 'auto' }}
                                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                                title="Interactive Preview"
                            />
                        </>
                    )}
                </div>
            </div>
        );
    }

    // ── DESIGN MODE: standard frame with header, all handles ──
    return (
        <div
            className="relative"
            onClick={handleSelect}
            onMouseDown={handleFrameDragStart}
            style={{ cursor: isDragging ? 'grabbing' : (isHandTool ? 'grab' : 'default') }}
        >
            <FrameHeader
                frame={frame}
                isActive={isSelected}
                onRefresh={handleRetry}
                onOpenNewTab={handleOpenInNewTab}
                onRestartServer={handleRestartServer}
                onRemove={handleRemove}
                visible={headerVisible}
            />

            <div
                className="relative"
                style={{
                    width: frame.width,
                    height: frame.height,
                    borderRadius: '2px',
                }}
            >
                {isSelected && (
                    <>
                        <div
                            className={`${handleStyle} w-3 h-3 cursor-nw-resize rounded-sm`}
                            style={{ top: -6, left: -6 }}
                            onMouseDown={(e) => handleResizeStart(e, 'nw')}
                        />
                        <div
                            className={`${handleStyle} w-3 h-3 cursor-ne-resize rounded-sm`}
                            style={{ top: -6, right: -6 }}
                            onMouseDown={(e) => handleResizeStart(e, 'ne')}
                        />
                        <div
                            className={`${handleStyle} w-3 h-3 cursor-sw-resize rounded-sm`}
                            style={{ bottom: -6, left: -6 }}
                            onMouseDown={(e) => handleResizeStart(e, 'sw')}
                        />
                        <div
                            className={`${handleStyle} w-3 h-3 cursor-se-resize rounded-sm`}
                            style={{ bottom: -6, right: -6 }}
                            onMouseDown={(e) => handleResizeStart(e, 'se')}
                        />

                        <div
                            className={`${handleStyle} cursor-n-resize`}
                            style={{ top: -1, left: 12, right: 12, height: 2 }}
                            onMouseDown={(e) => handleResizeStart(e, 'n')}
                        />
                        <div
                            className={`${handleStyle} cursor-s-resize`}
                            style={{ bottom: -1, left: 12, right: 12, height: 2 }}
                            onMouseDown={(e) => handleResizeStart(e, 's')}
                        />
                        <div
                            className={`${handleStyle} cursor-w-resize`}
                            style={{ left: -1, top: 12, bottom: 12, width: 2 }}
                            onMouseDown={(e) => handleResizeStart(e, 'w')}
                        />
                        <div
                            className={`${handleStyle} cursor-e-resize`}
                            style={{ right: -1, top: 12, bottom: 12, width: 2 }}
                            onMouseDown={(e) => handleResizeStart(e, 'e')}
                        />
                    </>
                )}

                <div className="w-full h-full bg-white overflow-hidden shadow-2xl">
                    {!previewUrl ? (
                        <div className="h-full flex flex-col items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100">
                            <p className="text-gray-600 text-lg mb-2">I&apos;m ready to flirt with your frontend!! 😉</p>
                            <p className="text-gray-400 text-sm">Backend is up, slow, and feeling smooth</p>
                        </div>
                    ) : (
                        <>
                            {isLoading && (
                                <div className="absolute inset-0 flex items-center justify-center bg-gray-50 z-10">
                                    <div className="flex flex-col items-center gap-3">
                                        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                                        <p className="text-gray-500 text-sm">Loading preview...</p>
                                    </div>
                                </div>
                            )}
                            <Frame
                                key={iframeKey}
                                frameId={frame.id}
                                projectUrl={previewUrl}
                                className="w-full h-full border-0"
                                onLoad={handleLoad}
                                style={{ pointerEvents: (resizing || isDragging || isPanning || isFrameScrolling || isVisualEditingDisabled) ? 'none' : 'auto' }}
                            />
                            {isVisualEditingDisabled && (
                                <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] z-20 flex items-center justify-center">
                                    <div className="bg-[#1a1a1a]/90 px-4 py-3 rounded-lg border border-[#333] shadow-xl flex items-center gap-3">
                                        <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                                        <span className="text-[#ccc] text-sm">AI is generating frontend code...</span>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>

                <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-[#1a1a1a] rounded text-[10px] text-[#888] whitespace-nowrap">
                    {frame.width} × {frame.height}
                </div>
            </div>
        </div>
    );
});

export default PreviewFrame;
