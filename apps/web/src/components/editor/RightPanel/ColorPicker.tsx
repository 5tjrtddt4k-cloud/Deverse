'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { ChevronDownIcon } from '@heroicons/react/16/solid';

// ─── Color math ──────────────────────────────────────────────────────────────

type RGB = { r: number; g: number; b: number };
type HSV = { h: number; s: number; v: number };
type HSL = { h: number; s: number; l: number };

function hsvToRgb(h: number, s: number, v: number): RGB {
    const f = (n: number) => {
        const k = (n + h / 60) % 6;
        return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    };
    return { r: Math.round(f(5) * 255), g: Math.round(f(3) * 255), b: Math.round(f(1) * 255) };
}

function rgbToHsv(r: number, g: number, b: number): HSV {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const v = max, s = max === 0 ? 0 : d / max;
    let h = 0;
    if (d !== 0) {
        if (max === r) h = ((g - b) / d % 6) * 60;
        else if (max === g) h = ((b - r) / d + 2) * 60;
        else h = ((r - g) / d + 4) * 60;
        if (h < 0) h += 360;
    }
    return { h, s, v };
}

function rgbToHsl(r: number, g: number, b: number): HSL {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0, s = 0;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
        else if (max === g) h = ((b - r) / d + 2) * 60;
        else h = ((r - g) / d + 4) * 60;
    }
    return { h, s, l };
}

function hexToRgb(hex: string): RGB | null {
    const c = hex.replace('#', '');
    const full = c.length === 3 ? c.split('').map(x => x + x).join('') : c;
    if (full.length !== 6) return null;
    const n = parseInt(full, 16);
    return isNaN(n) ? null : { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex(r: number, g: number, b: number): string {
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

// Canvas-based fallback: converts ANY valid CSS color (lab, oklab, oklch, etc.) to RGBA
function cssColorToRgba(value: string): { r: number; g: number; b: number; a: number } | null {
    if (typeof document === 'undefined') return null;
    try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = value;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
        return { r, g, b, a: a / 255 };
    } catch { return null; }
}

function parseColorValue(value: string): { h: number; s: number; v: number; a: number } {
    let r = 0, g = 0, b = 0, a = 1;

    const rgba = value.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)/);
    if (rgba) {
        r = parseInt(rgba[1]); g = parseInt(rgba[2]); b = parseInt(rgba[3]);
        a = rgba[4] !== undefined ? parseFloat(rgba[4]) : 1;
    } else {
        const rgb = hexToRgb(value);
        if (rgb) {
            r = rgb.r; g = rgb.g; b = rgb.b;
        } else {
            const parsed = cssColorToRgba(value);
            if (parsed) { r = parsed.r; g = parsed.g; b = parsed.b; a = parsed.a; }
        }
    }

    const hsv = rgbToHsv(r, g, b);
    return { ...hsv, a };
}

function buildOutput(h: number, s: number, v: number, a: number): string {
    const { r, g, b } = hsvToRgb(h, s, v);
    return a < 1 ? `rgba(${r}, ${g}, ${b}, ${Math.round(a * 100) / 100})` : rgbToHex(r, g, b);
}

// ─── Types ───────────────────────────────────────────────────────────────────

type GradientMode = 'solid' | 'linear' | 'radial';
type InputMode = 'hex' | 'rgb' | 'hsl' | 'p3';

interface GradientStop {
    id: string;
    position: number;
    h: number; s: number; v: number; a: number;
}

export interface ColorPickerProps {
    value: string;
    onChange: (value: string) => void;
    onClose: () => void;
    /** When true, only shows solid color picker (no gradient tabs) */
    solidOnly?: boolean;
}

// ─── Checkerboard helper ─────────────────────────────────────────────────────

const CHECKER = {
    backgroundImage:
        'linear-gradient(45deg,#333 25%,transparent 25%),' +
        'linear-gradient(-45deg,#333 25%,transparent 25%),' +
        'linear-gradient(45deg,transparent 75%,#333 75%),' +
        'linear-gradient(-45deg,transparent 75%,#333 75%)',
    backgroundSize: '8px 8px',
    backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0px',
    backgroundColor: '#1a1a1a',
};

// ─── Gradient builder ─────────────────────────────────────────────────────────

function buildCssGradient(stops: GradientStop[], mode: GradientMode, angle: number): string {
    const sorted = [...stops].sort((a, b) => a.position - b.position);
    const parts = sorted.map(s => {
        const { r, g, b } = hsvToRgb(s.h, s.s, s.v);
        return `rgba(${r},${g},${b},${s.a}) ${s.position}%`;
    }).join(', ');
    if (mode === 'radial') return `radial-gradient(circle, ${parts})`;
    return `linear-gradient(${angle}deg, ${parts})`;
}

// ─── Gradient parser ─────────────────────────────────────────────────────────

function parseGradientStops(stopsStr: string): GradientStop[] {
    const stops: GradientStop[] = [];
    const rgbaRe = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)\s+([\d.]+)%/g;
    let m;
    while ((m = rgbaRe.exec(stopsStr)) !== null) {
        const r = parseInt(m[1]), g = parseInt(m[2]), b = parseInt(m[3]);
        const a = m[4] !== undefined ? parseFloat(m[4]) : 1;
        const position = parseFloat(m[5]);
        const hsv = rgbToHsv(r, g, b);
        stops.push({ id: newStopId(), position, ...hsv, a });
    }
    if (stops.length === 0) {
        const hexRe = /#([0-9a-fA-F]{6})\s+([\d.]+)%/g;
        while ((m = hexRe.exec(stopsStr)) !== null) {
            const rgb = hexToRgb(m[1]);
            if (!rgb) continue;
            const position = parseFloat(m[2]);
            const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
            stops.push({ id: newStopId(), position, ...hsv, a: 1 });
        }
    }
    return stops;
}

function parseGradientValue(value: string): { mode: GradientMode; angle: number; stops: GradientStop[] } | null {
    const linearMatch = value.match(/^linear-gradient\(\s*([\d.]+)deg\s*,\s*(.+)\s*\)$/);
    if (linearMatch) {
        const angle = parseFloat(linearMatch[1]);
        const stops = parseGradientStops(linearMatch[2]);
        if (stops.length >= 2) return { mode: 'linear', angle, stops };
    }
    const radialMatch = value.match(/^radial-gradient\(\s*(?:circle\s*,\s*)?(.+)\s*\)$/);
    if (radialMatch) {
        const stops = parseGradientStops(radialMatch[1]);
        if (stops.length >= 2) return { mode: 'radial', angle: 90, stops };
    }
    return null;
}

// ─── Slider sub-component ────────────────────────────────────────────────────

function Slider({
    value, onChange, gradient, overlay
}: { value: number; onChange: (v: number) => void; gradient: string; overlay?: string }) {
    const trackRef = useRef<HTMLDivElement>(null);
    const dragging = useRef(false);

    const calc = useCallback((e: MouseEvent | React.MouseEvent) => {
        if (!trackRef.current) return;
        const rect = trackRef.current.getBoundingClientRect();
        const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        onChange(x);
    }, [onChange]);

    useEffect(() => {
        const move = (e: MouseEvent) => { if (dragging.current) calc(e); };
        const up = () => { dragging.current = false; };
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', up);
        return () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
    }, [calc]);

    return (
        <div
            ref={trackRef}
            className="relative h-3 rounded-full cursor-pointer select-none"
            style={{ background: gradient }}
            onMouseDown={(e) => { dragging.current = true; calc(e); }}
        >
            {overlay && (
                <div className="absolute inset-0 rounded-full" style={{ background: overlay }} />
            )}
            <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full border-2 border-white shadow-md pointer-events-none"
                style={{ left: `${value * 100}%`, backgroundColor: 'white' }}
            />
        </div>
    );
}

// ─── Spectrum picker ─────────────────────────────────────────────────────────

function Spectrum({
    hue, s, v, onChange
}: { hue: number; s: number; v: number; onChange: (s: number, v: number) => void }) {
    const ref = useRef<HTMLDivElement>(null);
    const dragging = useRef(false);

    const calc = useCallback((e: MouseEvent | React.MouseEvent) => {
        if (!ref.current) return;
        const rect = ref.current.getBoundingClientRect();
        const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
        onChange(nx, 1 - ny);
    }, [onChange]);

    useEffect(() => {
        const move = (e: MouseEvent) => { if (dragging.current) calc(e); };
        const up = () => { dragging.current = false; };
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', up);
        return () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
    }, [calc]);

    const handleColor = hsvToRgb(hue, s, v);

    return (
        <div
            ref={ref}
            className="relative w-full rounded-lg cursor-crosshair select-none"
            style={{ height: 160 }}
            onMouseDown={(e) => { dragging.current = true; calc(e); }}
        >
            <div
                className="absolute inset-0 rounded-lg"
                style={{ background: `linear-gradient(to right, #fff, hsl(${hue}, 100%, 50%))` }}
            />
            <div
                className="absolute inset-0 rounded-lg"
                style={{ background: 'linear-gradient(to bottom, transparent, #000)' }}
            />
            <div
                className="absolute w-[18px] h-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.3)] pointer-events-none"
                style={{
                    left: `${s * 100}%`,
                    top: `${(1 - v) * 100}%`,
                    backgroundColor: `rgb(${handleColor.r},${handleColor.g},${handleColor.b})`,
                }}
            />
        </div>
    );
}

// ─── Gradient stop editor ─────────────────────────────────────────────────────

function GradientBar({
    stops, activeId, onSelect, onAdd, onMove, cssGradient
}: {
    stops: GradientStop[];
    activeId: string;
    onSelect: (id: string) => void;
    onAdd: (pos: number) => void;
    onMove: (id: string, pos: number) => void;
    cssGradient: string;
}) {
    const barRef = useRef<HTMLDivElement>(null);
    const draggingId = useRef<string | null>(null);

    const getPos = (e: MouseEvent | React.MouseEvent) => {
        if (!barRef.current) return 0;
        const rect = barRef.current.getBoundingClientRect();
        return Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    };

    useEffect(() => {
        const move = (e: MouseEvent) => {
            if (draggingId.current) onMove(draggingId.current, getPos(e));
        };
        const up = () => { draggingId.current = null; };
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', up);
        return () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
    }, [onMove]);

    return (
        <div className="relative select-none" style={{ height: 32, paddingBottom: 12 }}>
            <div
                ref={barRef}
                className="absolute top-0 left-0 right-0 h-5 rounded cursor-copy"
                style={{ background: cssGradient, ...CHECKER }}
                onMouseDown={(e) => {
                    if ((e.target as HTMLElement).dataset.stopId) return;
                    onAdd(getPos(e));
                }}
            >
                <div className="absolute inset-0 rounded" style={{ background: cssGradient }} />
            </div>

            {stops.map(stop => {
                const { r, g, b } = hsvToRgb(stop.h, stop.s, stop.v);
                const isActive = stop.id === activeId;
                return (
                    <div
                        key={stop.id}
                        data-stop-id={stop.id}
                        className={`absolute bottom-0 -translate-x-1/2 cursor-pointer transition-transform ${isActive ? 'scale-110' : ''}`}
                        style={{ left: `${stop.position}%` }}
                        onMouseDown={(e) => {
                            e.stopPropagation();
                            draggingId.current = stop.id;
                            onSelect(stop.id);
                        }}
                    >
                        <div
                            className={`w-3.5 h-3.5 rounded-sm border-2 ${isActive ? 'border-white' : 'border-[#666]'} shadow-md`}
                            style={{ backgroundColor: `rgba(${r},${g},${b},${stop.a})` }}
                        />
                    </div>
                );
            })}
        </div>
    );
}

// ─── Input mode dropdown ────────────────────────────────────────────────────

function ModeDropdown({ value, onChange }: { value: InputMode; onChange: (m: InputMode) => void }) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const close = (e: PointerEvent) => {
            if (!ref.current?.contains(e.target as Node)) setOpen(false);
        };
        window.addEventListener('pointerdown', close);
        return () => window.removeEventListener('pointerdown', close);
    }, [open]);

    const modes: InputMode[] = ['hex', 'rgb', 'hsl', 'p3'];

    return (
        <div ref={ref} className="relative">
            <button
                onClick={() => setOpen(!open)}
                className="flex items-center gap-1 h-7 px-2 bg-[#1e1e1e] border border-[#2a2a2a] rounded-md hover:bg-[#252525] transition-colors"
            >
                <span className="text-[#999] text-[11px] font-medium uppercase">{value}</span>
                <ChevronDownIcon className="w-3 h-3 text-[#666]" />
            </button>
            {open && (
                <div className="absolute bottom-full left-0 mb-1 w-[72px] bg-[#1e1e1e] border border-[#2a2a2a] rounded-lg shadow-xl shadow-black/50 overflow-hidden z-10">
                    {modes.map(m => (
                        <button
                            key={m}
                            onClick={() => { onChange(m); setOpen(false); }}
                            className={`w-full text-left px-2.5 py-1.5 text-[11px] font-medium uppercase transition-colors ${
                                m === value ? 'text-white bg-[#2a2a2a]' : 'text-[#888] hover:text-white hover:bg-[#252525]'
                            }`}
                        >
                            {m}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

// ─── Main ColorPicker ─────────────────────────────────────────────────────────

let stopCounter = 0;
const newStopId = () => `stop-${++stopCounter}`;

export default function ColorPicker({ value, onChange, onClose: _onClose, solidOnly = false }: ColorPickerProps) {
    const [initState] = useState(() => {
        const grad = parseGradientValue(value);
        if (grad) {
            const firstStop = grad.stops[0];
            return {
                mode: grad.mode,
                h: firstStop.h, s: firstStop.s, v: firstStop.v, a: firstStop.a,
                angle: grad.angle,
                stops: grad.stops,
            };
        }
        const solid = parseColorValue(value);
        return {
            mode: 'solid' as GradientMode,
            h: solid.h, s: solid.s, v: solid.v, a: solid.a,
            angle: 90,
            stops: null as GradientStop[] | null,
        };
    });

    const [mode, setMode] = useState<GradientMode>(initState.mode);
    const [h, setH] = useState(initState.h);
    const [s, setS] = useState(initState.s);
    const [v, setV] = useState(initState.v);
    const [a, setA] = useState(initState.a);
    const [hexInput, setHexInput] = useState(() => {
        const rgb = hsvToRgb(initState.h, initState.s, initState.v);
        return rgbToHex(rgb.r, rgb.g, rgb.b).slice(1).toUpperCase();
    });
    const [rInput, setRInput] = useState(() => { const rgb = hsvToRgb(initState.h, initState.s, initState.v); return String(rgb.r); });
    const [gInput, setGInput] = useState(() => { const rgb = hsvToRgb(initState.h, initState.s, initState.v); return String(rgb.g); });
    const [bInput, setBInput] = useState(() => { const rgb = hsvToRgb(initState.h, initState.s, initState.v); return String(rgb.b); });
    const [inputMode, setInputMode] = useState<InputMode>('hex');

    // Gradient state
    const [gradAngle, setGradAngle] = useState(initState.angle);
    const [gradStops, setGradStops] = useState<GradientStop[]>(() =>
        initState.stops ?? [
            { id: newStopId(), position: 0, h: 0, s: 0, v: 0, a: 1 },
            { id: newStopId(), position: 100, h: 0, s: 0, v: 1, a: 1 },
        ]
    );
    const [activeStopId, setActiveStopId] = useState(gradStops[0].id);

    const activeStop = gradStops.find(s => s.id === activeStopId) ?? gradStops[0];
    const cssGradient = buildCssGradient(gradStops, mode, gradAngle);

    const syncInputs = useCallback((nh: number, ns: number, nv: number) => {
        const rgb = hsvToRgb(nh, ns, nv);
        setHexInput(rgbToHex(rgb.r, rgb.g, rgb.b).slice(1).toUpperCase());
        setRInput(String(rgb.r));
        setGInput(String(rgb.g));
        setBInput(String(rgb.b));
    }, []);

    const emitSolid = useCallback((nh: number, ns: number, nv: number, na: number) => {
        onChange(buildOutput(nh, ns, nv, na));
    }, [onChange]);

    const emitGradient = useCallback((stops: GradientStop[], m: GradientMode, angle: number) => {
        onChange(buildCssGradient(stops, m, angle));
    }, [onChange]);

    const handleSpectrumChange = (ns: number, nv: number) => {
        setS(ns); setV(nv);
        syncInputs(h, ns, nv);
        if (mode === 'solid') { emitSolid(h, ns, nv, a); }
        else {
            const updated = gradStops.map(st => st.id === activeStopId ? { ...st, s: ns, v: nv } : st);
            setGradStops(updated); emitGradient(updated, mode, gradAngle);
        }
    };

    const handleHueChange = (val: number) => {
        const nh = val * 360;
        setH(nh); syncInputs(nh, s, v);
        if (mode === 'solid') { emitSolid(nh, s, v, a); }
        else {
            const updated = gradStops.map(st => st.id === activeStopId ? { ...st, h: nh } : st);
            setGradStops(updated); emitGradient(updated, mode, gradAngle);
        }
    };

    const handleAlphaChange = (val: number) => {
        setA(val);
        if (mode === 'solid') { emitSolid(h, s, v, val); }
        else {
            const updated = gradStops.map(st => st.id === activeStopId ? { ...st, a: val } : st);
            setGradStops(updated); emitGradient(updated, mode, gradAngle);
        }
    };

    useEffect(() => {
        if (mode !== 'solid') {
            setH(activeStop.h); setS(activeStop.s); setV(activeStop.v); setA(activeStop.a);
            syncInputs(activeStop.h, activeStop.s, activeStop.v);
        }
    }, [activeStopId, mode]);

    const handleHexCommit = (raw: string) => {
        const rgb = hexToRgb(raw);
        if (!rgb) return;
        const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
        setH(hsv.h); setS(hsv.s); setV(hsv.v);
        setHexInput(rgbToHex(rgb.r, rgb.g, rgb.b).slice(1).toUpperCase());
        if (mode === 'solid') { emitSolid(hsv.h, hsv.s, hsv.v, a); }
        else {
            const updated = gradStops.map(st => st.id === activeStopId ? { ...st, ...hsv } : st);
            setGradStops(updated); emitGradient(updated, mode, gradAngle);
        }
    };

    const handleRgbCommit = () => {
        const r2 = parseInt(rInput), g2 = parseInt(gInput), b2 = parseInt(bInput);
        if ([r2, g2, b2].some(isNaN)) return;
        const hsv = rgbToHsv(r2, g2, b2);
        setH(hsv.h); setS(hsv.s); setV(hsv.v);
        setHexInput(rgbToHex(r2, g2, b2).slice(1).toUpperCase());
        if (mode === 'solid') { emitSolid(hsv.h, hsv.s, hsv.v, a); }
        else {
            const updated = gradStops.map(st => st.id === activeStopId ? { ...st, ...hsv } : st);
            setGradStops(updated); emitGradient(updated, mode, gradAngle);
        }
    };

    const handleAddStop = (position: number) => {
        const id = newStopId();
        const newStop: GradientStop = { id, position, h, s, v, a };
        const updated = [...gradStops, newStop];
        setGradStops(updated); setActiveStopId(id); emitGradient(updated, mode, gradAngle);
    };

    const handleMoveStop = useCallback((id: string, pos: number) => {
        setGradStops(prev => {
            const updated = prev.map(st => st.id === id ? { ...st, position: pos } : st);
            emitGradient(updated, mode, gradAngle);
            return updated;
        });
    }, [emitGradient, mode, gradAngle]);

    const handleRemoveStop = (id: string) => {
        if (gradStops.length <= 2) return;
        const updated = gradStops.filter(s => s.id !== id);
        setGradStops(updated);
        if (activeStopId === id) setActiveStopId(updated[0].id);
        emitGradient(updated, mode, gradAngle);
    };

    const currentRgb = hsvToRgb(h, s, v);
    const currentHsl = rgbToHsl(currentRgb.r, currentRgb.g, currentRgb.b);

    const inputCls = 'bg-[#111] border border-[#2a2a2a] rounded text-[#d4d4d4] text-[11px] outline-none focus:border-blue-500/50 transition-colors px-2 h-7 w-full font-mono placeholder:text-[#444]';

    // ── Render input fields based on mode ──
    const renderInputFields = () => {
        switch (inputMode) {
            case 'hex':
                return (
                    <div className="flex gap-1.5">
                        <div className="flex-1 flex items-center gap-1 h-8 px-2.5 bg-[#1e1e1e] border border-[#2a2a2a] rounded-md focus-within:border-[#444] transition-colors">
                            <input
                                type="text"
                                value={hexInput}
                                onChange={(e) => setHexInput(e.target.value.toUpperCase())}
                                onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') handleHexCommit(hexInput); }}
                                onBlur={() => handleHexCommit(hexInput)}
                                maxLength={6}
                                className="bg-transparent text-[#e0e0e0] text-[12px] font-mono outline-none flex-1 min-w-0"
                                placeholder="000000"
                            />
                        </div>
                        <div className="flex items-center h-8 px-2 bg-[#1e1e1e] border border-[#2a2a2a] rounded-md focus-within:border-[#444] transition-colors w-[56px]">
                            <input
                                type="text"
                                inputMode="numeric"
                                value={`${Math.round(a * 100)}`}
                                onChange={(e) => {
                                    const val = Math.max(0, Math.min(100, parseInt(e.target.value.replace(/[^0-9]/g, '')) || 0));
                                    handleAlphaChange(val / 100);
                                }}
                                onKeyDown={(e) => e.stopPropagation()}
                                className="bg-transparent text-[#e0e0e0] text-[12px] font-mono outline-none w-full min-w-0 text-right"
                            />
                            <span className="text-[#555] text-[11px] ml-0.5 shrink-0">%</span>
                        </div>
                    </div>
                );
            case 'rgb':
                return (
                    <div className="flex gap-1.5">
                        {[
                            { label: 'R', val: rInput, set: setRInput },
                            { label: 'G', val: gInput, set: setGInput },
                            { label: 'B', val: bInput, set: setBInput },
                        ].map(({ label, val, set }) => (
                            <div key={label} className="flex-1 min-w-0">
                                <div className="flex items-center h-8 px-2 bg-[#1e1e1e] border border-[#2a2a2a] rounded-md focus-within:border-[#444] transition-colors">
                                    <span className="text-[#555] text-[10px] mr-1 shrink-0">{label}</span>
                                    <input
                                        type="number"
                                        value={val}
                                        onChange={(e) => set(e.target.value)}
                                        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') handleRgbCommit(); }}
                                        onBlur={handleRgbCommit}
                                        min={0} max={255}
                                        className="bg-transparent text-[#e0e0e0] text-[12px] font-mono outline-none w-full min-w-0 text-right"
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                );
            case 'hsl':
                return (
                    <div className="flex gap-1.5">
                        {[
                            { label: 'H', val: Math.round(currentHsl.h) },
                            { label: 'S', val: Math.round(currentHsl.s * 100) },
                            { label: 'L', val: Math.round(currentHsl.l * 100) },
                        ].map(({ label, val }) => (
                            <div key={label} className="flex-1 min-w-0">
                                <div className="flex items-center h-8 px-2 bg-[#1e1e1e] border border-[#2a2a2a] rounded-md focus-within:border-[#444] transition-colors">
                                    <span className="text-[#555] text-[10px] mr-1 shrink-0">{label}</span>
                                    <input
                                        type="number"
                                        value={val}
                                        onChange={(e) => {
                                            const n = parseInt(e.target.value) || 0;
                                            let nh = currentHsl.h, ns = currentHsl.s, nl = currentHsl.l;
                                            if (label === 'H') nh = Math.max(0, Math.min(360, n));
                                            else if (label === 'S') ns = Math.max(0, Math.min(100, n)) / 100;
                                            else nl = Math.max(0, Math.min(100, n)) / 100;
                                            // HSL → RGB → HSV
                                            const c = (1 - Math.abs(2 * nl - 1)) * ns;
                                            const x = c * (1 - Math.abs((nh / 60) % 2 - 1));
                                            const m = nl - c / 2;
                                            let r1 = 0, g1 = 0, b1 = 0;
                                            if (nh < 60) { r1 = c; g1 = x; }
                                            else if (nh < 120) { r1 = x; g1 = c; }
                                            else if (nh < 180) { g1 = c; b1 = x; }
                                            else if (nh < 240) { g1 = x; b1 = c; }
                                            else if (nh < 300) { r1 = x; b1 = c; }
                                            else { r1 = c; b1 = x; }
                                            const r = Math.round((r1 + m) * 255);
                                            const g = Math.round((g1 + m) * 255);
                                            const b = Math.round((b1 + m) * 255);
                                            const hsv = rgbToHsv(r, g, b);
                                            setH(hsv.h); setS(hsv.s); setV(hsv.v);
                                            syncInputs(hsv.h, hsv.s, hsv.v);
                                            emitSolid(hsv.h, hsv.s, hsv.v, a);
                                        }}
                                        onKeyDown={(e) => e.stopPropagation()}
                                        className="bg-transparent text-[#e0e0e0] text-[12px] font-mono outline-none w-full min-w-0 text-right"
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                );
            case 'p3': {
                // Display P3 values (approximated from sRGB)
                const p3r = (currentRgb.r / 255).toFixed(3);
                const p3g = (currentRgb.g / 255).toFixed(3);
                const p3b = (currentRgb.b / 255).toFixed(3);
                return (
                    <div className="flex gap-1.5">
                        {[
                            { label: 'R', val: p3r },
                            { label: 'G', val: p3g },
                            { label: 'B', val: p3b },
                        ].map(({ label, val }) => (
                            <div key={label} className="flex-1 min-w-0">
                                <div className="flex items-center h-8 px-2 bg-[#1e1e1e] border border-[#2a2a2a] rounded-md focus-within:border-[#444] transition-colors">
                                    <span className="text-[#555] text-[10px] mr-1 shrink-0">{label}</span>
                                    <input
                                        type="text"
                                        value={val}
                                        readOnly
                                        className="bg-transparent text-[#e0e0e0] text-[12px] font-mono outline-none w-full min-w-0 text-right"
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                );
            }
        }
    };

    return (
        <div className="flex flex-col gap-3 p-3 overflow-hidden">

            {/* ── Mode tabs (hidden in solidOnly mode) ── */}
            {!solidOnly && (
                <div className="flex gap-0.5 p-0.5 bg-[#141414] rounded-lg border border-[#222]">
                    {(['solid', 'linear', 'radial'] as GradientMode[]).map(m => (
                        <button
                            key={m}
                            onClick={() => {
                                setMode(m);
                                if (m !== 'solid') emitGradient(gradStops, m, gradAngle);
                                else emitSolid(h, s, v, a);
                            }}
                            className={`flex-1 py-1 rounded-md text-[10px] font-medium capitalize transition-colors ${
                                mode === m
                                    ? 'bg-[#2a2a2a] text-white'
                                    : 'text-[#555] hover:text-[#888]'
                            }`}
                        >
                            {m}
                        </button>
                    ))}
                </div>
            )}

            {/* ── Gradient bar (gradient modes only) ── */}
            {!solidOnly && mode !== 'solid' && (
                <div className="flex flex-col gap-2">
                    <GradientBar
                        stops={gradStops}
                        activeId={activeStopId}
                        onSelect={setActiveStopId}
                        onAdd={handleAddStop}
                        onMove={handleMoveStop}
                        cssGradient={cssGradient}
                    />
                    <div className="flex items-center gap-2">
                        {mode === 'linear' && (
                            <div className="flex items-center gap-1.5 flex-1">
                                <span className="text-[#555] text-[10px] shrink-0">Angle</span>
                                <input
                                    type="number"
                                    value={Math.round(gradAngle)}
                                    onChange={(e) => {
                                        const ang = parseFloat(e.target.value);
                                        setGradAngle(ang);
                                        emitGradient(gradStops, mode, ang);
                                    }}
                                    onKeyDown={(e) => e.stopPropagation()}
                                    className={`${inputCls} w-16`}
                                    style={{ width: 64 }}
                                />
                                <span className="text-[#555] text-[10px]">°</span>
                            </div>
                        )}
                        <button
                            onClick={() => handleRemoveStop(activeStopId)}
                            disabled={gradStops.length <= 2}
                            className="text-[#555] hover:text-red-400 text-[10px] disabled:opacity-30 transition-colors ml-auto"
                            title="Remove stop"
                        >
                            Remove stop
                        </button>
                    </div>
                </div>
            )}

            {/* ── HSV Spectrum ── */}
            <Spectrum hue={h} s={s} v={v} onChange={handleSpectrumChange} />

            {/* ── Hue slider ── */}
            <div className="px-2">
                <Slider
                    value={h / 360}
                    onChange={handleHueChange}
                    gradient="linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)"
                />
            </div>

            {/* ── Alpha slider ── */}
            <div className="px-2">
                <div className="relative rounded-full" style={{ height: 12 }}>
                    <div className="absolute inset-0 rounded-full overflow-hidden" style={CHECKER} />
                    <div className="absolute inset-0 rounded-full overflow-hidden">
                        <div className="absolute inset-0" style={{ background: `linear-gradient(to right, transparent, rgb(${currentRgb.r},${currentRgb.g},${currentRgb.b}))` }} />
                    </div>
                    <Slider
                        value={a}
                        onChange={handleAlphaChange}
                        gradient="transparent"
                    />
                </div>
            </div>

            {/* ── Color value + opacity row (Framer-style) ── */}
            <div className="flex flex-col gap-2">
                {/* Swatch + value inputs */}
                <div className="flex gap-2 items-center">
                    {/* Color preview swatch */}
                    <div className="relative w-8 h-8 rounded-md shrink-0 overflow-hidden border border-[#2a2a2a]">
                        <div className="absolute inset-0" style={CHECKER} />
                        <div
                            className="absolute inset-0"
                            style={{ backgroundColor: `rgba(${currentRgb.r},${currentRgb.g},${currentRgb.b},${a})` }}
                        />
                    </div>
                    {/* Value fields */}
                    <div className="flex-1 min-w-0">
                        {renderInputFields()}
                    </div>
                </div>

                {/* Mode dropdown row */}
                <ModeDropdown value={inputMode} onChange={setInputMode} />
            </div>

        </div>
    );
}
