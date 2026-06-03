'use client';

import { useEffect, useLayoutEffect, useCallback, useMemo, useRef } from 'react';
import { observer } from 'mobx-react-lite';
import { Copy, Trash2 } from 'lucide-react';
import { useEditorEngine, useCanvasStore } from '@/stores';
import { useDeleteElement } from '@/hooks/useDeleteElement';
import { useDuplicateElement } from '@/hooks/useDuplicateElement';
import { debounce } from '@/utils/debounce';
import { PropertiesSkeleton } from '../LoadingStates';
import { PositionSection }  from './sections/PositionSection';
import { SizeSection }      from './sections/SizeSection';
import { LayoutSection }    from './sections/LayoutSection';
import { SpacingSection }   from './sections/SpacingSection';
import { StylesSection }    from './sections/StylesSection';
import { TextSection }      from './sections/TextSection';
import { EffectsSection }   from './sections/EffectsSection';
import { ClassesSection }   from './sections/ClassesSection';

// ─── Breakpoint helper ─────────────────────────────────────────────────────────

const getBreakpointPrefix = (w: number) => {
    if (w >= 1536) return '2xl:';
    if (w >= 1280) return 'xl:';
    if (w >= 1024) return 'lg:';
    if (w >= 768)  return 'md:';
    if (w >= 640)  return 'sm:';
    return '';
};

const TEXT_TAGS = ['p','h1','h2','h3','h4','h5','h6','span','a','button','label','li','td','th'];
const isTextElement = (t: string) => TEXT_TAGS.includes(t.toLowerCase());

// ─── Component ─────────────────────────────────────────────────────────────────

const PropertiesPanel = observer(() => {
    const engine = useEditorEngine();
    const { elementsManager, selectionManager, frameManager } = engine;
    const { deleteElement } = useDeleteElement();
    const { duplicateElement } = useDuplicateElement();
    const canvasStore = useCanvasStore();
    const { isPreloadConnected } = elementsManager;
    const { selectedOids, currentStyles, isLoadingStyles } = selectionManager;
    const selectedOid = selectedOids[0] || null;

    // Use the ACTIVE frame (the one the user clicked/interacted with) for breakpoint detection,
    // not the canvas-selected frame (which may be a different frame).
    const activeFrameId = frameManager.activeFrameId;
    const activeCanvasFrame = activeFrameId
        ? canvasStore.frames.find(f => f.id === activeFrameId)
        : null;
    const currentFrameWidth = activeCanvasFrame?.width ?? canvasStore.selectedFrame?.width ?? canvasStore.frames[0]?.width ?? 0;
    const widthRef = useRef(currentFrameWidth);
    useEffect(() => { widthRef.current = currentFrameWidth; }, [currentFrameWidth]);

    const selectedNode = selectedOid ? elementsManager.findNode(selectedOid) : null;

    // Cache last selection so panel stays populated when deselecting
    const lastNodeRef  = useRef<typeof selectedNode>(null);
    const lastOidRef   = useRef<string | null>(null);
    const lastStyleRef = useRef<Record<string, string>>({});

    if (selectedOid && selectedNode) { lastNodeRef.current = selectedNode; lastOidRef.current = selectedOid; }
    if (selectedOid && Object.keys(currentStyles).length > 0) { lastStyleRef.current = currentStyles; }

    const displayNode   = selectedNode   ?? lastNodeRef.current;
    const displayOid    = selectedOid    ?? lastOidRef.current;
    const displayStyles = Object.keys(currentStyles).length > 0 ? currentStyles : lastStyleRef.current;
    const isStale       = !selectedOid && !!displayOid;

    useEffect(() => {
        if (selectedOid && isPreloadConnected) selectionManager.fetchComputedStyles(selectedOid);
    }, [selectedOid, isPreloadConnected, selectionManager]);

    // ── Style update (per-property debounce) ─────────────────────────────────
    // A single debounce would cancel earlier property changes when multiple
    // properties are set in quick succession (e.g. handleFillChange sets both
    // backgroundColor and backgroundImage). Using a per-property debounce map
    // ensures each property's update fires independently.
    const debounceMapRef = useRef<Map<string, (...args: unknown[]) => void>>(new Map());

    const applyStyleUpdate = useCallback(async (property: string, value: string, beforeValue: string) => {
        if (!selectedOid) return;
        const { convertStyleToTailwind } = await import('@/lib/utils/styleToTailwind');
        const { twMerge }                = await import('tailwind-merge');
        const { createStyleAction }      = await import('@/types/actions');
        const prefix        = getBreakpointPrefix(widthRef.current);
        const baseClass     = convertStyleToTailwind(property, value);
        const tailwindClass = baseClass ? (prefix ? `${prefix}${baseClass}` : baseClass) : '';
        if (tailwindClass) {
            const node   = elementsManager.findNode(selectedOid);
            const cur    = node?.className || '';

            // ── Responsive-aware merge ─────────────────────────────────
            // When editing on mobile (no prefix), Tailwind's mobile-first
            // system means the base class cascades to ALL breakpoints.
            // To prevent desktop from changing, promote the old base class
            // to sm: so larger viewports keep their current appearance.
            let classesBeforeMerge = cur;
            if (!prefix && baseClass && beforeValue) {
                const oldBaseClass = convertStyleToTailwind(property, beforeValue);
                if (oldBaseClass && oldBaseClass !== baseClass) {
                    // Check if any breakpoint-prefixed class in the same utility group exists.
                    // twMerge returns 1 class when two classes conflict (same utility group).
                    const classes = cur.split(/\s+/);
                    const bpPrefixes = ['sm:', 'md:', 'lg:', 'xl:', '2xl:'];
                    const hasResponsiveOverride = bpPrefixes.some(bp =>
                        classes.some(cls => {
                            if (!cls.startsWith(bp)) return false;
                            const stripped = cls.slice(bp.length);
                            return twMerge(oldBaseClass, stripped).split(/\s+/).length === 1;
                        })
                    );
                    if (!hasResponsiveOverride) {
                        // Promote old base to sm: so desktop keeps its appearance
                        classesBeforeMerge = twMerge(cur, `sm:${oldBaseClass}`);
                    }
                }
            }
            const merged = twMerge(classesBeforeMerge, tailwindClass);
            await elementsManager.updateAttribute(selectedOid, 'className', merged);
            await selectionManager.updateStyle(selectedOid, { [property]: value });
            const am  = elementsManager.engine.actionManager;
            const act = createStyleAction(selectedOid, '',
                { className: cur, inlineStyles: { [property]: beforeValue } },
                { className: merged, inlineStyles: { [property]: '' } },
                `Change ${property} to ${tailwindClass}`);
            try { await am.recordAction(act); }
            catch (e) {
                console.error('[Props] record failed', e);
                await elementsManager.updateAttribute(selectedOid, 'className', cur);
                await selectionManager.updateStyle(selectedOid, { [property]: beforeValue });
            }
        } else {
            await selectionManager.updateStyle(selectedOid, { [property]: value });
            const am  = elementsManager.engine.actionManager;
            const act = createStyleAction(selectedOid, '',
                { inlineStyles: { [property]: beforeValue } },
                { inlineStyles: { [property]: value } },
                `Change ${property} to ${value}`);
            try { await am.recordAction(act); }
            catch (e) {
                console.error('[Props] record failed', e);
                await selectionManager.updateStyle(selectedOid, { [property]: beforeValue });
            }
        }
    }, [selectedOid, elementsManager, selectionManager]);

    const getDebouncedForProperty = useCallback((property: string) => {
        let fn = debounceMapRef.current.get(property);
        if (!fn) {
            fn = debounce((...args: unknown[]) => {
                applyStyleUpdate(args[0] as string, args[1] as string, args[2] as string);
            }, 300);
            debounceMapRef.current.set(property, fn);
        }
        return fn;
    }, [applyStyleUpdate]);

    // Clear debounce map when element changes
    useEffect(() => { debounceMapRef.current.clear(); }, [selectedOid]);

    const sc = useCallback((property: string, value: string) => {
        if (!selectedOid) return;
        // Immediate visual update on the iframe element (no debounce)
        const preload = elementsManager.engine.frameManager.getPreload();
        if (preload) preload.updateStyle(selectedOid, { [property]: value });
        // Optimistic update: immediately reflect the value in the properties panel
        // so scrubbers/inputs show the live value without waiting for debounce
        selectionManager.optimisticUpdateStyle(property, value);
        // Per-property debounce: Tailwind class conversion + undo action recording
        const debouncedFn = getDebouncedForProperty(property);
        debouncedFn(property, value, currentStyles[property] || '');
    }, [getDebouncedForProperty, currentStyles, selectedOid, elementsManager, selectionManager]);

    // ── Class update ─────────────────────────────────────────────────────────
    const debouncedUpdateClass = useMemo(
        () => debounce(async (value: string, before: string) => {
            if (!selectedOid) return;
            await elementsManager.updateAttribute(selectedOid, 'className', value);
            const { createStyleAction } = await import('@/types/actions');
            const am  = elementsManager.engine.actionManager;
            const act = createStyleAction(selectedOid, '',
                { className: before }, { className: value }, 'Update classes');
            try { await am.recordAction(act); }
            catch (e) {
                console.error('class update failed', e);
                await elementsManager.updateAttribute(selectedOid, 'className', before);
            }
        }, 300),
        [selectedOid, elementsManager]
    );

    const handleClassChange = useCallback((v: string) => {
        if (!selectedOid) return;
        debouncedUpdateClass(v, displayNode?.className || '');
    }, [debouncedUpdateClass, displayNode, selectedOid]);

    const handleTextChange = useCallback((v: string) => {
        if (!selectedOid) return;
        elementsManager.updateText(selectedOid, v);
    }, [selectedOid, elementsManager]);

    const g = (p: string, d = '') => displayStyles[p] || d;

    // ── Scroll preservation: save position on scroll, restore after style updates ──
    const scrollRef    = useRef<HTMLDivElement>(null);
    const savedScroll  = useRef(0);

    // Reset to top when switching elements
    useEffect(() => { savedScroll.current = 0; }, [selectedOid]);

    // Restore after every re-render triggered by style changes
    useLayoutEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = savedScroll.current;
    });

    // ── Empty state ──────────────────────────────────────────────────────────
    if (!displayOid) {
        return (
            <div className="flex flex-col items-center justify-center h-full gap-3 px-8 text-center">
                <div className="w-10 h-10 rounded-2xl bg-[#1e1e1e] flex items-center justify-center">
                    <svg className="w-5 h-5 text-[#2e2e2e]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.042 21.672L13.684 16.6m0 0l-2.51 2.225.569-9.47 5.227 7.917-3.286-.672zm-7.518-.267A8.25 8.25 0 1120.25 10.5M8.288 14.212A5.25 5.25 0 1117.25 10.5" />
                    </svg>
                </div>
                <p className="text-[#383838] text-[12px] leading-relaxed">Select an element to edit its properties</p>
            </div>
        );
    }

    // Only show skeleton on initial load (no styles yet). During style refreshes
    // (e.g. after updateStyle → fetchComputedStyles), keep sections mounted so
    // color pickers, open states, and live values survive the re-fetch.
    const hasAnyStyles = Object.keys(displayStyles).length > 0;
    if (isLoadingStyles && !isStale && !hasAnyStyles) return <PropertiesSkeleton />;

    const hasText = displayNode ? isTextElement(displayNode.tagName) : false;

    return (
        <div
            ref={scrollRef}
            onScroll={e => { savedScroll.current = (e.currentTarget).scrollTop; }}
            className={`flex flex-col h-full bg-[#191919] overflow-y-auto custom-scrollbar overflow-x-hidden ${isStale ? 'pointer-events-none opacity-40' : ''}`}
        >

            {/* ── Element header ── */}
            <div className="flex flex-col px-3 pt-2.5 pb-2 border-b border-[#272727] shrink-0 gap-1">
                <div className="flex items-center gap-2">
                    <code className="px-2 py-1 bg-[#252525] rounded-md text-[#6e8cff] text-[11px] font-mono">
                        &lt;{displayNode?.tagName.toLowerCase() ?? '?'}&gt;
                    </code>
                    {isStale && <span className="text-[11px] text-[#444] italic">read-only</span>}
                    <div className="flex-1" />
                    {!isStale && selectedOid && (
                        <div className="flex items-center gap-0.5">
                            <button
                                onClick={() => duplicateElement(selectedOid)}
                                className="p-1 rounded hover:bg-[#252525] text-[#555] hover:text-[#aaa] transition-colors"
                                title="Duplicate"
                            >
                                <Copy size={13} />
                            </button>
                            <button
                                onClick={() => deleteElement(selectedOid)}
                                className="p-1 rounded hover:bg-[#252525] text-[#555] hover:text-red-400 transition-colors"
                                title="Delete"
                            >
                                <Trash2 size={13} />
                            </button>
                        </div>
                    )}
                </div>
                {displayNode?.className && (
                    <p className="text-[10px] text-[#555] truncate font-mono max-w-full leading-tight">
                        {displayNode.className}
                    </p>
                )}
            </div>

            <PositionSection g={g} sc={sc} />
            <SizeSection     g={g} sc={sc} />
            <LayoutSection   g={g} sc={sc} />
            <SpacingSection  g={g} sc={sc} />
            <StylesSection   g={g} sc={sc} />

            {hasText && (
                <TextSection
                    g={g} sc={sc}
                    displayNode={displayNode}
                    onTextChange={handleTextChange}
                />
            )}

            <EffectsSection g={g} sc={sc} />
            <ClassesSection
                displayNode={displayNode}
                onChange={handleClassChange}
                currentWidth={currentFrameWidth}
            />

        </div>
    );
});

export default PropertiesPanel;
