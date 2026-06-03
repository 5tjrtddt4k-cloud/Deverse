'use client';

import { observer } from 'mobx-react-lite';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useCanvasStore, useProjectStore } from '@/stores';
import { XMarkIcon, PaperAirplaneIcon, SparklesIcon } from '@heroicons/react/24/outline';
import * as canvasApi from '@/libs/canvasApi';
import type { DrawingStroke } from '@/types/editor';

const SketchPromptModal = observer(() => {
    const canvasStore = useCanvasStore();
    const projectStore = useProjectStore();
    const [isOpen, setIsOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [promptText, setPromptText] = useState('');
    const [error, setError] = useState('');
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    // Listen for interpret-sketch event from Toolbar
    useEffect(() => {
        const handler = () => {
            if (canvasStore.drawingStrokes.length === 0) return;
            setIsOpen(true);
            setError('');
            setPromptText('');
            captureAndInterpret();
        };
        window.addEventListener('interpret-sketch', handler);
        return () => window.removeEventListener('interpret-sketch', handler);
    }, [canvasStore.drawingStrokes]);

    const captureAndInterpret = useCallback(async () => {
        const projectId = projectStore.project?.id;
        if (!projectId) return;

        setIsLoading(true);
        setError('');

        try {
            // Capture strokes to an offscreen canvas as PNG
            const blob = await renderStrokesToBlob(canvasStore.drawingStrokes);
            if (!blob) {
                setError('Failed to capture sketch.');
                setIsLoading(false);
                return;
            }

            const result = await canvasApi.interpretSketch(projectId, blob);
            if (result) {
                setPromptText(result.prompt);
            } else {
                setError('Failed to interpret sketch. Please try again.');
            }
        } catch (err) {
            setError('An error occurred while interpreting the sketch.');
        } finally {
            setIsLoading(false);
        }
    }, [canvasStore.drawingStrokes, projectStore.project?.id]);

    const handleSendToChat = useCallback(() => {
        if (!promptText.trim()) return;
        // Dispatch event that ChatPanel can listen for
        window.dispatchEvent(new CustomEvent('sketch-prompt-to-chat', {
            detail: { prompt: promptText.trim() },
        }));
        setIsOpen(false);
    }, [promptText]);

    const handleClose = () => {
        setIsOpen(false);
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/60 z-[9999] flex items-center justify-center p-4">
            <div
                className="bg-[#1a1a1a] border border-[#333] rounded-xl shadow-2xl w-full max-w-lg"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-[#333]">
                    <div className="flex items-center gap-2">
                        <SparklesIcon className="w-5 h-5 text-purple-400" />
                        <h3 className="text-white text-sm font-medium">Interpret Sketch</h3>
                    </div>
                    <button
                        onClick={handleClose}
                        className="p-1 text-[#666] hover:text-white rounded transition-colors"
                    >
                        <XMarkIcon className="w-5 h-5" />
                    </button>
                </div>

                {/* Body */}
                <div className="p-4">
                    {isLoading ? (
                        <div className="flex flex-col items-center justify-center py-8 gap-3">
                            <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
                            <p className="text-sm text-[#999]">Analyzing your sketch...</p>
                        </div>
                    ) : error ? (
                        <div className="text-center py-6">
                            <p className="text-red-400 text-sm mb-3">{error}</p>
                            <button
                                onClick={captureAndInterpret}
                                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-sm rounded-lg transition-colors"
                            >
                                Retry
                            </button>
                        </div>
                    ) : (
                        <>
                            <p className="text-[#999] text-xs mb-2">
                                AI-generated prompt from your sketch. Edit as needed before sending.
                            </p>
                            <textarea
                                ref={textareaRef}
                                value={promptText}
                                onChange={(e) => setPromptText(e.target.value)}
                                className="w-full h-48 bg-[#111] border border-[#333] rounded-lg px-3 py-2 text-white text-sm resize-none focus:outline-none focus:border-purple-500 transition-colors"
                                placeholder="Interpreted prompt will appear here..."
                            />
                        </>
                    )}
                </div>

                {/* Footer */}
                {!isLoading && !error && promptText && (
                    <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[#333]">
                        <button
                            onClick={handleClose}
                            className="px-3 py-1.5 text-sm text-[#999] hover:text-white transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleSendToChat}
                            className="flex items-center gap-1.5 px-4 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-sm rounded-lg transition-colors"
                        >
                            <PaperAirplaneIcon className="w-4 h-4" />
                            Send to Chat
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
});

/**
 * Renders drawing strokes to an offscreen canvas and returns as PNG Blob.
 */
async function renderStrokesToBlob(strokes: DrawingStroke[]): Promise<Blob | null> {
    if (strokes.length === 0) return null;

    // Calculate bounds
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const stroke of strokes) {
        if (stroke.type === 'path' && stroke.points) {
            for (const pt of stroke.points) {
                minX = Math.min(minX, pt.x);
                minY = Math.min(minY, pt.y);
                maxX = Math.max(maxX, pt.x);
                maxY = Math.max(maxY, pt.y);
            }
        } else if (stroke.type === 'rect' && stroke.bounds) {
            const b = stroke.bounds;
            minX = Math.min(minX, b.x);
            minY = Math.min(minY, b.y);
            maxX = Math.max(maxX, b.x + b.w);
            maxY = Math.max(maxY, b.y + b.h);
        }
    }

    const padding = 40;
    const width = Math.max(200, maxX - minX + padding * 2);
    const height = Math.max(200, maxY - minY + padding * 2);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // White background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    // Draw strokes
    ctx.translate(-minX + padding, -minY + padding);
    for (const stroke of strokes) {
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = stroke.lineWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (stroke.type === 'path' && stroke.points && stroke.points.length > 1) {
            ctx.beginPath();
            ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
            for (let i = 1; i < stroke.points.length; i++) {
                ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
            }
            ctx.stroke();
        } else if (stroke.type === 'rect' && stroke.bounds) {
            const b = stroke.bounds;
            ctx.strokeRect(b.x, b.y, b.w, b.h);
        } else if (stroke.type === 'text' && stroke.text && stroke.bounds) {
            ctx.font = '14px sans-serif';
            ctx.fillStyle = '#000000';
            ctx.fillText(stroke.text, stroke.bounds.x, stroke.bounds.y);
        }
    }

    return new Promise((resolve) => {
        canvas.toBlob((blob) => resolve(blob), 'image/png');
    });
}

export default SketchPromptModal;
