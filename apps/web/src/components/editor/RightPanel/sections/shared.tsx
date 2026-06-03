'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight } from 'lucide-react';
import ColorPicker from '../ColorPicker';

// ─── Types ─────────────────────────────────────────────────────────────────────

export type GFn = (prop: string, defaultVal?: string) => string;
export type SCFn = (prop: string, val: string) => void;

export interface DisplayNode {
    tagName: string;
    className: string;
    textContent: string;
}

// ─── Color helpers ─────────────────────────────────────────────────────────────

// Canvas fallback: converts ANY valid CSS color (lab, oklab, oklch …) to RGBA
function cssColorToRgba(val: string): { r: number; g: number; b: number; a: number } | null {
    if (typeof document === 'undefined') return null;
    try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = val;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
        return { r, g, b, a: a / 255 };
    } catch { return null; }
}

function rgbaToHex(r: number, g: number, b: number): string {
    return [r, g, b].map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function isGradientValue(val: string): boolean {
    return val.startsWith('linear-gradient') || val.startsWith('radial-gradient');
}

export function extractHex(val: string): string {
    if (!val || val === 'transparent') return '';
    // Gradients cannot be represented as a single hex color
    if (isGradientValue(val)) return '';
    // rgba / rgb
    const m = val.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/);
    if (m) return rgbaToHex(parseInt(m[1]), parseInt(m[2]), parseInt(m[3]));
    // plain hex
    const hex = val.replace('#', '');
    if (/^[0-9a-fA-F]{6}$/.test(hex)) return hex.toUpperCase();
    if (/^[0-9a-fA-F]{3}$/.test(hex)) return (hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2]).toUpperCase();
    // fallback: canvas converts lab/oklab/oklch/etc. to pixel data
    const parsed = cssColorToRgba(val);
    if (parsed) return rgbaToHex(parsed.r, parsed.g, parsed.b);
    return '';
}

export function extractOpacity(val: string): number {
    if (!val || val === 'transparent') return 0;
    const m = val.match(/rgba?\([^,]+,[^,]+,[^,]+,\s*([\d.]+)/);
    if (m) return Math.round(parseFloat(m[1]) * 100);
    // fallback for lab/oklab with alpha
    const parsed = cssColorToRgba(val);
    if (parsed) return Math.round(parsed.a * 100);
    return 100;
}

export function buildColor(hex: string, opacity: number): string {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const a = (opacity / 100).toFixed(2);
    return opacity === 100 ? `#${hex}` : `rgba(${r},${g},${b},${a})`;
}

// ─── Design tokens ─────────────────────────────────────────────────────────────

export const CHECKER: React.CSSProperties = {
    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3Crect width='4' height='4' fill='%23555'/%3E%3Crect x='4' y='4' width='4' height='4' fill='%23555'/%3E%3Crect x='4' y='0' width='4' height='4' fill='%23333'/%3E%3Crect x='0' y='4' width='4' height='4' fill='%23333'/%3E%3C/svg%3E")`,
};

export const inputCls = [
    'h-[32px] w-full px-3',
    'bg-[#252525] rounded-lg',
    'text-[13px] text-[#e0e0e0]',
    'outline-none focus:bg-[#2d2d2d] transition-colors',
    'placeholder:text-[#666]',
].join(' ');

const chevronBg = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8' fill='%23666' viewBox='0 0 16 16'%3E%3Cpath d='M8 11L3 6h10l-5 5z'/%3E%3C/svg%3E")`;
export const selectCls = inputCls + ' appearance-none cursor-pointer';

// ─── Section (collapsible, animated) ────────────────────────────────────────────

export const Section = ({
    title, icon, defaultOpen = true, children,
}: {
    title: string; icon?: React.ReactNode; defaultOpen?: boolean; children: React.ReactNode;
}) => {
    const [open, setOpen] = useState(defaultOpen);
    const contentRef = useRef<HTMLDivElement>(null);
    const [height, setHeight] = useState<number>(0);

    useEffect(() => {
        if (!contentRef.current) return;
        const el = contentRef.current;
        const ro = new ResizeObserver(() => { setHeight(el.scrollHeight); });
        ro.observe(el);
        setHeight(el.scrollHeight);
        return () => ro.disconnect();
    }, []);

    return (
        <div className="border-t border-[#272727]">
            <button
                className="w-full flex items-center gap-2 px-3 h-[40px] hover:bg-[#1e1e1e] transition-colors"
                onClick={() => setOpen(o => !o)}
            >
                <ChevronRight
                    size={14}
                    className="text-[#555] shrink-0 transition-transform duration-150"
                    style={{ transform: open ? 'rotate(90deg)' : 'rotate(0deg)' }}
                />
                {icon && <span className="text-[#555] shrink-0 flex items-center">{icon}</span>}
                <span className="text-[13px] font-medium text-[#e2e2e2] tracking-[-0.01em] flex-1 text-left">{title}</span>
            </button>
            <div
                className="overflow-hidden transition-all duration-200 ease-in-out"
                style={{ maxHeight: open ? height : 0, opacity: open ? 1 : 0 }}
            >
                <div ref={contentRef} className="px-3 pb-3 flex flex-col gap-2">
                    {children}
                </div>
            </div>
        </div>
    );
};

// ─── PropInput ─────────────────────────────────────────────────────────────────

export const PropInput = ({
    value, onChange, placeholder, className,
}: {
    value: string; onChange: (v: string) => void;
    placeholder?: string; className?: string;
}) => {
    const [local, setLocal] = useState(value);
    const [focused, setFocused] = useState(false);
    useEffect(() => { if (!focused) setLocal(value); }, [value, focused]);
    const commit = useCallback(() => { if (local !== value) onChange(local); }, [local, value, onChange]);
    return (
        <input
            type="text" value={local}
            onChange={e => setLocal(e.target.value)}
            onKeyDown={e => {
                e.stopPropagation();
                if (e.key === 'Enter') { commit(); (e.target as HTMLInputElement).blur(); }
                if (e.key === 'Escape') { setLocal(value); (e.target as HTMLInputElement).blur(); }
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => { setFocused(false); commit(); }}
            placeholder={placeholder}
            className={className ?? inputCls}
        />
    );
};

// ─── NumericInput (scrubbable) ───────────────────────────────────────────────

export function parseCssNumeric(val: string): { num: number; unit: string } | null {
    const m = val.match(/^(-?\d+(?:\.\d+)?)\s*(px|%|rem|em|vw|vh|pt|ch|ex|svh|dvh|lvh|svw|dvw|lvw|)$/);
    if (!m) return null;
    return { num: parseFloat(m[1]), unit: m[2] || 'px' };
}

export const NumericInput = ({
    value, onChange, placeholder, className, min, max, step = 1,
}: {
    value: string; onChange: (v: string) => void;
    placeholder?: string; className?: string;
    min?: number; max?: number; step?: number;
}) => {
    const parsed = parseCssNumeric(value);
    const [local, setLocal] = useState(value);
    const [focused, setFocused] = useState(false);
    const [scrubbing, setScrubbing] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const startX = useRef(0);
    const startVal = useRef(0);
    const didDrag = useRef(false);

    useEffect(() => { if (!focused && !scrubbing) setLocal(value); }, [value, focused, scrubbing]);

    // Non-numeric values fall back to plain PropInput
    if (!parsed && value && value !== '') {
        return <PropInput value={value} onChange={onChange} placeholder={placeholder} className={className} />;
    }

    const numVal = parsed?.num ?? 0;
    const unit = parsed?.unit ?? 'px';

    const clamp = (n: number) => {
        let v = n;
        if (min !== undefined) v = Math.max(min, v);
        if (max !== undefined) v = Math.min(max, v);
        return Math.round(v * 10) / 10;
    };

    const handleMouseDown = (e: React.MouseEvent) => {
        if (focused) return;
        e.preventDefault();
        startX.current = e.clientX;
        startVal.current = numVal;
        didDrag.current = false;
        const onMove = (me: MouseEvent) => {
            const dx = me.clientX - startX.current;
            if (!didDrag.current && Math.abs(dx) < 3) return;
            didDrag.current = true;
            setScrubbing(true);
            const multiplier = me.shiftKey ? 10 : me.altKey ? 0.1 : 1;
            const next = clamp(startVal.current + dx * step * multiplier);
            const newVal = `${next}${unit}`;
            setLocal(newVal);
            onChange(newVal);
        };
        const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
            setScrubbing(false);
            if (!didDrag.current) {
                inputRef.current?.focus();
                inputRef.current?.select();
            }
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    };

    const commit = () => { if (local !== value) onChange(local); };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const dir = e.key === 'ArrowUp' ? 1 : -1;
            const mult = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
            const next = clamp(numVal + dir * step * mult);
            const newVal = `${next}${unit}`;
            setLocal(newVal);
            onChange(newVal);
        }
        if (e.key === 'Enter') { commit(); inputRef.current?.blur(); }
        if (e.key === 'Escape') { setLocal(value); inputRef.current?.blur(); }
    };

    return (
        <div
            className={`relative flex items-center ${className ?? inputCls} ${!focused ? 'cursor-ew-resize select-none' : 'cursor-text'}`}
            onMouseDown={!focused ? handleMouseDown : undefined}
        >
            <input
                ref={inputRef}
                type="text"
                value={focused ? local : (parsed ? String(parsed.num) : local)}
                onChange={e => setLocal(e.target.value)}
                onFocus={() => { setFocused(true); setLocal(value); }}
                onBlur={() => { setFocused(false); commit(); }}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                className="flex-1 bg-transparent outline-none text-[13px] text-[#e0e0e0] min-w-0 placeholder:text-[#666]"
                style={{ cursor: 'inherit' }}
            />
            {parsed && !focused && (
                <span className="text-[#555] text-[11px] shrink-0 pointer-events-none">{unit}</span>
            )}
        </div>
    );
};

// ─── PropSelect ────────────────────────────────────────────────────────────────

export const PropSelect = ({
    value, onChange, options, optgroups, className,
}: {
    value: string; onChange: (v: string) => void;
    options?: { label: string; value: string }[];
    optgroups?: { label: string; options: { label: string; value: string }[] }[];
    className?: string;
}) => (
    <select
        value={value} onChange={e => onChange(e.target.value)}
        className={className ?? selectCls}
        style={{ backgroundImage: chevronBg, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 10px center', paddingRight: 28 }}
    >
        {options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        {optgroups?.map(g => (
            <optgroup key={g.label} label={g.label}>
                {g.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </optgroup>
        ))}
    </select>
);

// ─── LabelRow ──────────────────────────────────────────────────────────────────

export const LabelRow = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div className="flex items-center gap-2 min-w-0">
        <span className="text-[12px] text-[#888] shrink-0 leading-none w-[62px]">{label}</span>
        <div className="flex-1 min-w-0">{children}</div>
    </div>
);

// ─── TwoCol ────────────────────────────────────────────────────────────────────

export const TwoCol = ({ children }: { children: React.ReactNode }) => (
    <div className="grid grid-cols-2 gap-1.5">{children}</div>
);

// ─── SegBtns (sliding pill) ──────────────────────────────────────────────────

interface SegOpt { value: string; icon: React.ReactNode; title: string; }
export const SegBtns = ({
    options, value, onChange,
}: {
    options: SegOpt[]; value: string; onChange: (v: string) => void;
}) => {
    const idx = options.findIndex(o => o.value === value);
    const n = options.length;
    return (
        <div className="relative flex bg-[#222] rounded-lg border border-[#2a2a2a] p-[3px]">
            {/* sliding pill */}
            {idx >= 0 && (
                <div
                    className="absolute top-[3px] bottom-[3px] rounded-md bg-[#333] transition-all duration-200 ease-out"
                    style={{
                        width: `calc(${100 / n}% - ${6 / n}px)`,
                        left: `calc(${idx * (100 / n)}% + 3px)`,
                    }}
                />
            )}
            {options.map(o => (
                <button key={o.value} title={o.title} onClick={() => onChange(o.value)}
                    className={`relative z-[1] flex-1 flex items-center justify-center h-[28px] rounded-md transition-colors ${
                        value === o.value ? 'text-[#e0e0e0]' : 'text-[#555] hover:text-[#888]'
                    }`}>
                    {o.icon}
                </button>
            ))}
        </div>
    );
};

// ─── YesNo ─────────────────────────────────────────────────────────────────────

export const YesNo = ({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) => (
    <div className="flex bg-[#252525] rounded-lg h-[32px] p-[3px] gap-[2px]">
        <button
            onClick={() => onChange(true)}
            className={`flex-1 text-[13px] rounded-md px-3 transition-colors ${
                value ? 'bg-[#363636] text-[#e0e0e0]' : 'text-[#555] hover:text-[#888]'
            }`}
        >Yes</button>
        <button
            onClick={() => onChange(false)}
            className={`flex-1 text-[13px] rounded-md px-3 transition-colors ${
                !value ? 'bg-[#363636] text-[#e0e0e0]' : 'text-[#555] hover:text-[#888]'
            }`}
        >No</button>
    </div>
);

// ─── ColorRow ─────────────────────────────────────────────────────────────────

export const ColorRow = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => {
    const swatchRef = useRef<HTMLDivElement>(null);
    const pickerRef = useRef<HTMLDivElement>(null);
    const openRef = useRef(false);
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState({ top: 0, left: 0 });

    // ── Live value: tracks picker output instantly (no debounce wait) ──
    const [liveValue, setLiveValue] = useState(value);
    // Sync from prop when picker is closed (store catches up after debounce)
    useEffect(() => { if (!openRef.current) setLiveValue(value); }, [value]);

    // What to display: live when picker open, else prop
    const displayVal = openRef.current ? liveValue : value;
    const isGrad = isGradientValue(displayVal);

    const [hexLocal, setHexLocal] = useState(() => extractHex(value));
    const [hexFocused, setHexFocused] = useState(false);
    const [opLocal, setOpLocal] = useState(() => extractOpacity(value));
    const [opDraft, setOpDraft] = useState('');
    const [opFocused, setOpFocused] = useState(false);

    // Sync hex/opacity from display value
    useEffect(() => {
        if (!hexFocused && !isGrad) setHexLocal(extractHex(displayVal));
    }, [displayVal, hexFocused, isGrad]);

    useEffect(() => {
        if (!opFocused && !isGrad) setOpLocal(extractOpacity(displayVal));
    }, [displayVal, opFocused, isGrad]);

    const commitColor = (hex: string, op: number) => {
        // Guard: don't commit solid color while picker is open
        if (openRef.current) return;
        if (hex.length === 6 && /^[0-9a-fA-F]{6}$/i.test(hex)) {
            const built = buildColor(hex, op);
            setLiveValue(built);
            onChange(built);
        }
    };

    // Picker onChange: update live value instantly + push to parent
    const handlePickerChange = useCallback((v: string) => {
        setLiveValue(v);
        onChange(v);
    }, [onChange]);

    const openPicker = () => {
        if (openRef.current) return; // already open
        if (!swatchRef.current) return;
        const r = swatchRef.current.getBoundingClientRect();
        const pickerW = 272, gap = 8;
        let left = r.left - pickerW - gap;
        if (left < 8) left = r.left + r.width + gap;
        let top = r.top;
        const pickerH = 500;
        if (top + pickerH > window.innerHeight - 8) top = Math.max(8, window.innerHeight - pickerH - 8);
        setPos({ top, left });
        setLiveValue(value);
        openRef.current = true;
        setOpen(true);
    };

    const closePicker = useCallback(() => {
        openRef.current = false;
        setOpen(false);
    }, []);

    // ── Outside click detection via native DOM event (capture phase) ──
    // This is far more reliable than a backdrop overlay with React portals.
    useEffect(() => {
        if (!open) return;
        const onPointerDown = (e: PointerEvent) => {
            const target = e.target as Node;
            // Click inside the picker portal — ignore
            if (pickerRef.current?.contains(target)) return;
            // Click on the swatch/gradient button — ignore (openPicker handles toggle)
            if (swatchRef.current?.contains(target)) return;
            // Anything else — close
            closePicker();
        };
        // Defer so the opening click itself doesn't immediately close
        const raf = requestAnimationFrame(() => {
            document.addEventListener('pointerdown', onPointerDown, true);
        });
        return () => {
            cancelAnimationFrame(raf);
            document.removeEventListener('pointerdown', onPointerDown, true);
        };
    }, [open, closePicker]);

    const swatchStyle: React.CSSProperties = isGrad
        ? { backgroundImage: displayVal }
        : { backgroundColor: displayVal || 'transparent' };

    return (
        <>
            <div className="flex items-center gap-1.5 min-w-0 w-full">
                {/* Swatch */}
                <div ref={swatchRef} onClick={openPicker}
                    className="relative w-[26px] h-[26px] rounded-md overflow-hidden cursor-pointer shrink-0 hover:opacity-80 transition-opacity">
                    <div className="absolute inset-0" style={CHECKER} />
                    <div className="absolute inset-0" style={swatchStyle} />
                </div>

                {isGrad ? (
                    <button onClick={openPicker}
                        className="flex-1 h-[32px] px-3 bg-[#252525] rounded-lg text-[#666] text-[13px] text-left truncate min-w-0">
                        Gradient
                    </button>
                ) : (
                    <>
                        {/* Hex */}
                        <div className="flex items-center h-[32px] px-2 bg-[#252525] rounded-lg gap-1 focus-within:bg-[#2d2d2d] transition-colors flex-1 min-w-0">
                            <span className="text-[#666] text-[11px] shrink-0">#</span>
                            <input
                                type="text" value={hexLocal} maxLength={6}
                                onChange={e => setHexLocal(e.target.value.toUpperCase().replace(/[^0-9A-F]/g, ''))}
                                onFocus={() => setHexFocused(true)}
                                onBlur={() => { setHexFocused(false); commitColor(hexLocal, opLocal); }}
                                onKeyDown={e => {
                                    e.stopPropagation();
                                    if (e.key === 'Enter') { commitColor(hexLocal, opLocal); (e.target as HTMLInputElement).blur(); }
                                }}
                                placeholder="000000"
                                className="flex-1 bg-transparent text-[12px] text-[#e0e0e0] font-mono outline-none min-w-0 placeholder:text-[#555]"
                            />
                        </div>
                        {/* Opacity */}
                        <div className="flex items-center h-[32px] px-1.5 bg-[#252525] rounded-lg gap-0.5 focus-within:bg-[#2d2d2d] transition-colors shrink-0 w-[52px]">
                            <input
                                type="text"
                                inputMode="numeric"
                                value={opFocused ? opDraft : String(opLocal)}
                                onFocus={() => { setOpFocused(true); setOpDraft(String(opLocal)); }}
                                onChange={e => setOpDraft(e.target.value.replace(/[^0-9]/g, ''))}
                                onBlur={() => {
                                    setOpFocused(false);
                                    const n = Math.max(0, Math.min(100, parseInt(opDraft) || 0));
                                    setOpLocal(n);
                                    commitColor(hexLocal, n);
                                }}
                                onKeyDown={e => {
                                    e.stopPropagation();
                                    if (e.key === 'Enter') {
                                        const n = Math.max(0, Math.min(100, parseInt(opDraft) || 0));
                                        setOpLocal(n);
                                        commitColor(hexLocal, n);
                                        (e.target as HTMLInputElement).blur();
                                    }
                                }}
                                className="flex-1 bg-transparent text-[12px] text-[#e0e0e0] outline-none text-right min-w-0 w-0"
                            />
                            <span className="text-[#666] text-[10px] shrink-0">%</span>
                        </div>
                    </>
                )}
            </div>

            {/* Picker portal — no backdrop overlay, uses native pointerdown outside detection */}
            {open && typeof document !== 'undefined' && createPortal(
                <div
                    ref={pickerRef}
                    className="fixed z-[9999] w-[272px] bg-[#161616] border border-[#282828] rounded-xl shadow-2xl shadow-black/70"
                    style={{ top: pos.top, left: pos.left }}
                    onMouseDown={e => e.stopPropagation()}
                    onPointerDown={e => e.stopPropagation()}
                    onClick={e => e.stopPropagation()}
                >
                    <ColorPicker value={liveValue} onChange={handlePickerChange} onClose={closePicker} />
                </div>,
                document.body
            )}
        </>
    );
};

// ─── ContentArea ───────────────────────────────────────────────────────────────

export const ContentArea = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => {
    const [local, setLocal] = useState(value);
    const [focused, setFocused] = useState(false);
    useEffect(() => { if (!focused) setLocal(value); }, [value, focused]);
    return (
        <textarea
            value={local}
            onChange={e => setLocal(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => { setFocused(false); if (local !== value) onChange(local); }}
            onKeyDown={e => {
                e.stopPropagation();
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onChange(local); (e.target as HTMLTextAreaElement).blur(); }
                if (e.key === 'Escape') { setLocal(value); (e.target as HTMLTextAreaElement).blur(); }
            }}
            className="w-full px-3 py-2 bg-[#252525] rounded-lg text-[13px] text-[#e0e0e0] outline-none focus:bg-[#2d2d2d] resize-none min-h-[64px] transition-colors placeholder:text-[#666]"
            placeholder="Enter text content..."
        />
    );
};

// ─── Size utilities ────────────────────────────────────────────────────────────

export const CONSTRAINTS = [
    { value: 'fixed', label: 'Fixed' },
    { value: 'fill',  label: 'Fill'  },
    { value: 'fit',   label: 'Fit'   },
    { value: 'auto',  label: 'Auto'  },
];

export function detectConstraint(val: string): string {
    if (!val || val === 'auto') return 'auto';
    if (val === '100%') return 'fill';
    if (val === 'fit-content') return 'fit';
    return 'fixed';
}

export function filterDefault(val: string): string {
    return ['none', '0px', '0'].includes(val ?? '') ? '' : (val ?? '');
}

// ─── Font data ─────────────────────────────────────────────────────────────────

export const FONTS = {
    system: [
        { label: 'System',       value: 'system-ui' },
        { label: 'Arial',        value: 'Arial, sans-serif' },
        { label: 'Georgia',      value: 'Georgia, serif' },
        { label: 'Courier New',  value: '"Courier New", monospace' },
    ],
    google: [
        { label: 'Inter',            value: '"Inter", sans-serif' },
        { label: 'Roboto',           value: '"Roboto", sans-serif' },
        { label: 'Open Sans',        value: '"Open Sans", sans-serif' },
        { label: 'Montserrat',       value: '"Montserrat", sans-serif' },
        { label: 'Poppins',          value: '"Poppins", sans-serif' },
        { label: 'Playfair Display', value: '"Playfair Display", serif' },
        { label: 'Source Code Pro',  value: '"Source Code Pro", monospace' },
    ],
};

export const WEIGHTS = [
    { label: 'Thin',     value: '100' },
    { label: 'Light',    value: '300' },
    { label: 'Regular',  value: '400' },
    { label: 'Medium',   value: '500' },
    { label: 'Semibold', value: '600' },
    { label: 'Bold',     value: '700' },
    { label: 'Black',    value: '900' },
];
