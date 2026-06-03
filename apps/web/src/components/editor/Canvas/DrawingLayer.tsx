'use client';

import { useRef, useCallback, useEffect, useState } from 'react';
import type { CanvasTool, DrawingStroke } from '@/types/editor';

interface DrawingLayerProps {
    zoom: number;
    panX: number;
    panY: number;
    tool: CanvasTool;
    strokes: DrawingStroke[];
    onStrokeComplete: (stroke: DrawingStroke) => void;
    onStrokeRemove: (id: string) => void;
    onToolDeactivate?: () => void;
    containerSize: { width: number; height: number };
}

const STROKE_COLOR = '#3b82f6';
const STROKE_WIDTH = 2;

export default function DrawingLayer({
    zoom,
    panX,
    panY,
    tool,
    strokes,
    onStrokeComplete,
    onStrokeRemove,
    onToolDeactivate,
    containerSize,
}: DrawingLayerProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const currentStrokeRef = useRef<DrawingStroke | null>(null);
    const rectStartRef = useRef<{ x: number; y: number } | null>(null);

    // Convert screen coords to canvas-space coords (inverse of zoom/pan transform)
    const screenToCanvas = useCallback((clientX: number, clientY: number) => {
        const canvas = canvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        // Screen position relative to center of the container
        const screenX = clientX - rect.left - containerSize.width / 2;
        const screenY = clientY - rect.top - containerSize.height / 2;
        // Reverse the zoom/pan transform to get canvas-space coords
        const canvasX = (screenX - panX) / zoom;
        const canvasY = (screenY - panY) / zoom;
        return { x: canvasX, y: canvasY };
    }, [zoom, panX, panY, containerSize]);

    // Canvas-space to pixel coords on the <canvas> element
    const canvasToPixel = useCallback((cx: number, cy: number) => {
        return {
            px: (cx * zoom + panX) + containerSize.width / 2,
            py: (cy * zoom + panY) + containerSize.height / 2,
        };
    }, [zoom, panX, panY, containerSize]);

    // ── Render all strokes ──
    const renderStrokes = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Set canvas size (handle retina)
        const dpr = window.devicePixelRatio || 1;
        canvas.width = containerSize.width * dpr;
        canvas.height = containerSize.height * dpr;
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, containerSize.width, containerSize.height);

        const allStrokes = [...strokes];
        if (currentStrokeRef.current) {
            allStrokes.push(currentStrokeRef.current);
        }

        for (const stroke of allStrokes) {
            ctx.strokeStyle = stroke.color;
            ctx.lineWidth = stroke.lineWidth * zoom;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            if (stroke.type === 'path' && stroke.points && stroke.points.length > 1) {
                ctx.beginPath();
                const first = canvasToPixel(stroke.points[0].x, stroke.points[0].y);
                ctx.moveTo(first.px, first.py);
                for (let i = 1; i < stroke.points.length; i++) {
                    const p = canvasToPixel(stroke.points[i].x, stroke.points[i].y);
                    ctx.lineTo(p.px, p.py);
                }
                ctx.stroke();
            } else if (stroke.type === 'rect' && stroke.bounds) {
                const topLeft = canvasToPixel(stroke.bounds.x, stroke.bounds.y);
                const bottomRight = canvasToPixel(
                    stroke.bounds.x + stroke.bounds.w,
                    stroke.bounds.y + stroke.bounds.h,
                );
                ctx.strokeRect(
                    topLeft.px, topLeft.py,
                    bottomRight.px - topLeft.px,
                    bottomRight.py - topLeft.py,
                );
            } else if (stroke.type === 'text' && stroke.text && stroke.bounds) {
                const pos = canvasToPixel(stroke.bounds.x, stroke.bounds.y);
                ctx.font = `${14 * zoom}px sans-serif`;
                ctx.fillStyle = stroke.color;
                ctx.fillText(stroke.text, pos.px, pos.py);
            }
        }
    }, [strokes, zoom, panX, panY, containerSize, canvasToPixel]);

    // Re-render on any relevant change
    useEffect(() => {
        renderStrokes();
    }, [renderStrokes]);

    // Also render on animation frame while drawing
    useEffect(() => {
        if (!isDrawing) return;
        let raf: number;
        const tick = () => {
            renderStrokes();
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [isDrawing, renderStrokes]);

    // ── Mouse handlers ──
    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const pos = screenToCanvas(e.clientX, e.clientY);

        if (tool === 'eraser') {
            // Find and remove the nearest stroke
            let closestId: string | null = null;
            let closestDist = 20 / zoom; // 20px hit radius

            for (const stroke of strokes) {
                if (stroke.type === 'path' && stroke.points) {
                    for (const pt of stroke.points) {
                        const dist = Math.hypot(pt.x - pos.x, pt.y - pos.y);
                        if (dist < closestDist) {
                            closestDist = dist;
                            closestId = stroke.id;
                        }
                    }
                } else if (stroke.type === 'rect' && stroke.bounds) {
                    const b = stroke.bounds;
                    const cx = b.x + b.w / 2;
                    const cy = b.y + b.h / 2;
                    const dist = Math.hypot(cx - pos.x, cy - pos.y);
                    if (dist < closestDist + Math.max(b.w, b.h) / 2) {
                        closestDist = dist;
                        closestId = stroke.id;
                    }
                }
            }

            if (closestId) {
                onStrokeRemove(closestId);
            }
            return;
        }

        setIsDrawing(true);

        if (tool === 'pencil') {
            currentStrokeRef.current = {
                id: crypto.randomUUID(),
                type: 'path',
                points: [pos],
                color: STROKE_COLOR,
                lineWidth: STROKE_WIDTH,
            };
        } else if (tool === 'rectangle') {
            rectStartRef.current = pos;
            currentStrokeRef.current = {
                id: crypto.randomUUID(),
                type: 'rect',
                bounds: { x: pos.x, y: pos.y, w: 0, h: 0 },
                color: STROKE_COLOR,
                lineWidth: STROKE_WIDTH,
            };
        }
    }, [tool, screenToCanvas, strokes, onStrokeRemove, zoom]);

    const handleMouseMove = useCallback((e: React.MouseEvent) => {
        if (!isDrawing || !currentStrokeRef.current) return;
        const pos = screenToCanvas(e.clientX, e.clientY);

        if (tool === 'pencil' && currentStrokeRef.current.points) {
            currentStrokeRef.current.points.push(pos);
        } else if (tool === 'rectangle' && rectStartRef.current) {
            const start = rectStartRef.current;
            currentStrokeRef.current.bounds = {
                x: Math.min(start.x, pos.x),
                y: Math.min(start.y, pos.y),
                w: Math.abs(pos.x - start.x),
                h: Math.abs(pos.y - start.y),
            };
        }
    }, [isDrawing, tool, screenToCanvas]);

    const handleMouseUp = useCallback(() => {
        if (!isDrawing || !currentStrokeRef.current) {
            setIsDrawing(false);
            return;
        }

        const stroke = currentStrokeRef.current;

        // Only save strokes with meaningful content
        const isValid =
            (stroke.type === 'path' && stroke.points && stroke.points.length > 2) ||
            (stroke.type === 'rect' && stroke.bounds && stroke.bounds.w > 5 && stroke.bounds.h > 5);

        if (isValid) {
            onStrokeComplete(stroke);
        } else if (tool === 'pencil' || tool === 'rectangle') {
            onToolDeactivate?.();
        }

        currentStrokeRef.current = null;
        rectStartRef.current = null;
        setIsDrawing(false);
    }, [isDrawing, onStrokeComplete, tool, onToolDeactivate]);

    const getCursor = () => {
        if (tool === 'pencil') return 'crosshair';
        if (tool === 'rectangle') return 'crosshair';
        if (tool === 'eraser') return 'pointer';
        return 'default';
    };

    return (
        <canvas
            ref={canvasRef}
            className="absolute inset-0"
            style={{
                width: containerSize.width,
                height: containerSize.height,
                cursor: getCursor(),
                zIndex: 30,
                pointerEvents: (tool === 'pencil' || tool === 'rectangle' || tool === 'eraser') ? 'auto' : 'none',
            }}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
        />
    );
}
