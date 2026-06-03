'use client';

/**
 * SelectionOverlay Component — Framer-style per-frame overlays
 *
 * Active frame (the one the user clicked/interacted with):
 *   - Solid blue border on selected elements with resize handles
 *   - Solid border on parent of selected element
 *   - Dashed border on hovered elements
 *
 * Inactive frames:
 *   - Faint "ghost" outline of selected elements only (no hover, no parent, no handles)
 *
 * Borders render OUTSIDE the element with a small gap.
 * Border thickness and gap are zoom-compensated so they stay visually consistent.
 *
 * Uses pointer-events:none so clicks pass through to the iframe below.
 */

import { observer } from 'mobx-react-lite';
import { useEditorEngine, useCanvasStore } from '@/stores';
import type { LayerNode, SerializableDOMRect } from '@/types/preload';

// ============================================================================
// Constants
// ============================================================================

/** Text elements that should NOT have resize handles */
const TEXT_TAGS = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'a', 'label', 'li', 'td', 'th'];

const isTextElement = (tagName: string): boolean =>
    TEXT_TAGS.includes(tagName.toLowerCase());

/** Desired visual sizes in screen pixels (before zoom compensation) */
const BORDER_PX = 2;      // border thickness
const GAP_PX = 2;          // gap between element edge and border
const HANDLE_W = 16;       // midpoint handle length
const HANDLE_H = 4;        // midpoint handle thickness
const HANDLE_OFFSET = 3;   // how far handle sticks out from border

// ============================================================================
// Types
// ============================================================================

interface SelectionOverlayProps {
    frameOffset?: { x: number; y: number };
    frameId?: string;
}

interface SelectionBoxOptions {
    isHover?: boolean;
    isParent?: boolean;
    showResizeHandles?: boolean;
    isGhost?: boolean;
}

// ============================================================================
// SelectionOverlay Component
// ============================================================================

export const SelectionOverlay = observer(({
    frameOffset = { x: 0, y: 0 },
    frameId
}: SelectionOverlayProps) => {
    const { elementsManager, selectionManager, frameManager } = useEditorEngine();
    const canvasStore = useCanvasStore();

    const isActiveFrame = frameId ? frameId === frameManager.activeFrameId : true;
    const zoom = canvasStore.zoom;

    // Zoom compensation: keep visual size constant regardless of canvas zoom.
    // Clamp so borders don't become absurdly thick at very low zoom or sub-pixel at high zoom.
    const comp = (px: number) => {
        const compensated = px / zoom;
        // At very high zoom (>2x), allow border to grow but cap at 2x desired size
        // At very low zoom (<0.2x), cap so border doesn't exceed 5x desired size in canvas space
        return Math.min(Math.max(compensated, px * 0.5), px * 5);
    };

    const layerTree = frameId
        ? elementsManager.getFrameTree(frameId)
        : elementsManager.layerTree;
    const { selectedOids, hoveredOid, hoveredFrameId } = selectionManager;

    const findLayerNode = (oid: string, nodes: LayerNode[]): LayerNode | null => {
        for (const node of nodes) {
            if (node.oid === oid) return node;
            const found = findLayerNode(oid, node.children);
            if (found) return found;
        }
        return null;
    };

    const findParentNode = (oid: string, nodes: LayerNode[]): LayerNode | null => {
        for (const node of nodes) {
            for (const child of node.children) {
                if (child.oid === oid) return node;
            }
            const found = findParentNode(oid, node.children);
            if (found) return found;
        }
        return null;
    };

    const HEADER_OFFSET = 36; // h-8 (32px) + mb-1 (4px) from FrameHeader
    const transformRect = (rect: SerializableDOMRect) => ({
        left: rect.left,
        top: rect.top + HEADER_OFFSET,
        width: rect.width,
        height: rect.height,
    });

    // ── Render selection box ──
    const renderSelectionBox = (
        oid: string,
        options: SelectionBoxOptions = {}
    ) => {
        const {
            isHover = false,
            isParent = false,
            showResizeHandles = true,
            isGhost = false,
        } = options;
        const node = findLayerNode(oid, layerTree);
        if (!node || !node.rect) return null;

        const { left, top, width, height } = transformRect(node.rect);
        if (width < 1 || height < 1) return null;

        // Zoom-compensated values
        const border = comp(BORDER_PX);
        const gap = comp(GAP_PX);
        // Your colors (preserved exactly)
        const BLUE = '#3b82f6';
        const BLUE_70 = 'rgba(59, 131, 246, 1)';
        const BLUE_40 = 'rgba(59, 130, 246, 0.4)';
        const BLUE_35 = 'rgba(119, 167, 243, 0.63)';

        // ── Ghost mode (inactive frames) ──
        if (isGhost) {
            return (
                <div
                    key={`ghost-${oid}`}
                    className="absolute pointer-events-none"
                    style={{
                        left: left - gap,
                        top: top - gap,
                        width: width + gap * 2,
                        height: height + gap * 2,
                        border: `${border}px solid ${BLUE_35}`,
                        borderRadius: '2px',
                        boxSizing: 'border-box',
                    }}
                />
            );
        }

        // ── Active frame styles ──
        let borderCSS: string;
        if (isHover) {
            borderCSS = `${border}px dashed ${BLUE_70}`;
        } else if (isParent) {
            borderCSS = `${border}px solid ${BLUE_40}`;
        } else {
            borderCSS = `${border}px solid ${BLUE}`;
        }

        const keyPrefix = isHover ? 'hover' : (isParent ? 'parent' : 'select');

        // Zoom-compensated handle sizes
        const hW = comp(HANDLE_W);
        const hH = comp(HANDLE_H);
        const hOff = comp(HANDLE_OFFSET);

        return (
            <div
                key={`${keyPrefix}-${oid}`}
                className="absolute pointer-events-none"
                style={{
                    left: left - gap,
                    top: top - gap,
                    width: width + gap * 2,
                    height: height + gap * 2,
                    border: borderCSS,
                    borderRadius: '2px',
                    boxSizing: 'border-box',
                }}
            >
                {/* Midpoint resize handles */}
                {!isHover && !isParent && showResizeHandles && (
                    <>
                        {/* Top */}
                        <div
                            className="absolute rounded-full pointer-events-auto"
                            style={{
                                top: -hOff,
                                left: '50%',
                                transform: 'translateX(-50%)',
                                width: hW,
                                height: hH,
                                backgroundColor: BLUE,
                                cursor: 'n-resize',
                            }}
                        />
                        {/* Bottom */}
                        <div
                            className="absolute rounded-full pointer-events-auto"
                            style={{
                                bottom: -hOff,
                                left: '50%',
                                transform: 'translateX(-50%)',
                                width: hW,
                                height: hH,
                                backgroundColor: BLUE,
                                cursor: 's-resize',
                            }}
                        />
                        {/* Left */}
                        <div
                            className="absolute rounded-full pointer-events-auto"
                            style={{
                                left: -hOff,
                                top: '50%',
                                transform: 'translateY(-50%)',
                                width: hH,
                                height: hW,
                                backgroundColor: BLUE,
                                cursor: 'w-resize',
                            }}
                        />
                        {/* Right */}
                        <div
                            className="absolute rounded-full pointer-events-auto"
                            style={{
                                right: -hOff,
                                top: '50%',
                                transform: 'translateY(-50%)',
                                width: hH,
                                height: hW,
                                backgroundColor: BLUE,
                                cursor: 'e-resize',
                            }}
                        />
                    </>
                )}
            </div>
        );
    };

    // Don't render if no selection and no hover (or hover is on a different frame)
    const isHoverForThisFrame = hoveredOid && (!hoveredFrameId || hoveredFrameId === frameId);
    if (selectedOids.length === 0 && !isHoverForThisFrame) {
        return null;
    }

    // ── INACTIVE FRAME: ghost outlines only ──
    if (!isActiveFrame) {
        if (selectedOids.length === 0) return null;
        return (
            <div
                className="absolute inset-0 pointer-events-none"
                data-testid="selection-overlay-ghost"
            >
                {selectedOids.map((oid: string) =>
                    renderSelectionBox(oid, { isGhost: true })
                )}
            </div>
        );
    }

    // ── ACTIVE FRAME: full selection overlay ──
    return (
        <div
            className="absolute inset-0 pointer-events-none"
            data-testid="selection-overlay"
        >
            {/* Hover highlight (if not selected) — only on the frame being hovered */}
            {hoveredOid && !selectedOids.includes(hoveredOid) && (!hoveredFrameId || hoveredFrameId === frameId) && (
                renderSelectionBox(hoveredOid, { isHover: true })
            )}

            {/* Parent outline */}
            {selectedOids.map((oid: string) => {
                const parentNode = findParentNode(oid, layerTree);
                if (parentNode) {
                    return renderSelectionBox(parentNode.oid, { isParent: true });
                }
                return null;
            })}

            {/* Selected element boxes */}
            {selectedOids.map((oid: string) => {
                const node = findLayerNode(oid, layerTree);
                const showHandles = node ? !isTextElement(node.tagName) : true;
                return renderSelectionBox(oid, { showResizeHandles: showHandles });
            })}
        </div>
    );
});

SelectionOverlay.displayName = 'SelectionOverlay';

export default SelectionOverlay;
