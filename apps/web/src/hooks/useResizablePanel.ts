import { useCallback, useEffect, useRef, useState } from 'react';

interface UseResizablePanelOptions {
    width: number;
    minWidth: number;
    maxWidth: number;
    /** 'left' = handle on right edge (drag right to widen), 'right' = handle on left edge (drag left to widen) */
    side: 'left' | 'right';
    onResize: (width: number) => void;
}

export function useResizablePanel({
    width,
    minWidth,
    maxWidth,
    side,
    onResize,
}: UseResizablePanelOptions) {
    const [isResizing, setIsResizing] = useState(false);
    const startXRef = useRef(0);
    const startWidthRef = useRef(0);

    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        startXRef.current = e.clientX;
        startWidthRef.current = width;
        setIsResizing(true);
    }, [width]);

    useEffect(() => {
        if (!isResizing) return;

        const handleMouseMove = (e: MouseEvent) => {
            const delta = e.clientX - startXRef.current;
            const newWidth = side === 'left'
                ? startWidthRef.current + delta
                : startWidthRef.current - delta;
            onResize(Math.max(minWidth, Math.min(maxWidth, newWidth)));
        };

        const handleMouseUp = () => {
            setIsResizing(false);
        };

        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'col-resize';

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);

        return () => {
            document.body.style.userSelect = '';
            document.body.style.cursor = '';
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isResizing, side, minWidth, maxWidth, onResize]);

    return {
        isResizing,
        handleProps: {
            onMouseDown: handleMouseDown,
        },
    };
}
