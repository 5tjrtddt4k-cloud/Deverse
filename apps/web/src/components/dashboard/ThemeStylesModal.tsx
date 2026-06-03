'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { XMarkIcon } from '@heroicons/react/24/solid';
import { THEMES, type ThemePreset } from '@/data/themes';
import ColorPicker from '@/components/editor/RightPanel/ColorPicker';

/* ═══════════════════════════════════════════════════════════════════════════════
   TYPES & HELPERS
   ═══════════════════════════════════════════════════════════════════════════════ */
interface ThemeStylesModalProps {
    isOpen: boolean;
    selectedThemeId: string;
    initialOverrides?: Record<string, string>;
    onSelect: (themeId: string, overrides?: Record<string, string>) => void;
    onClose: () => void;
}

type Mode = 'light' | 'dark';
type ViewMode = 'dashboard' | 'landing';

interface ThemeOverrides {
    [key: string]: string;
}

interface ScopedOverrides {
    light: ThemeOverrides;
    dark: ThemeOverrides;
}

const EMPTY_SCOPED: ScopedOverrides = { light: {}, dark: {} };

const COLOR_KEYS = [
    { key: '--primary', label: 'Primary' },
    { key: '--secondary', label: 'Secondary' },
    { key: '--accent', label: 'Accent' },
    { key: '--destructive', label: 'Destructive' },
    { key: '--background', label: 'Background' },
    { key: '--foreground', label: 'Foreground' },
    { key: '--card', label: 'Card' },
    { key: '--border', label: 'Border' },
] as const;

const RADIUS_STOPS = [
    { value: '0px', label: 'None' },
    { value: '0.25rem', label: '0.25' },
    { value: '0.375rem', label: '0.375' },
    { value: '0.5rem', label: '0.5' },
    { value: '0.625rem', label: '0.625' },
    { value: '0.75rem', label: '0.75' },
    { value: '1rem', label: '1.0' },
    { value: '1.25rem', label: '1.25' },
    { value: '1.5rem', label: '1.5' },
];

const FONT_OPTIONS = [
    'Inter', 'DM Sans', 'IBM Plex Mono', 'JetBrains Mono',
    'Space Grotesk', 'Nunito', 'Playfair Display', 'Fira Code',
    'Manrope', 'Outfit', 'Plus Jakarta Sans', 'Sora',
    'system-ui',
];

const FONT_WEIGHT_OPTIONS = [
    { value: '300', label: 'Light' },
    { value: '400', label: 'Regular' },
    { value: '500', label: 'Medium' },
    { value: '600', label: 'Semibold' },
    { value: '700', label: 'Bold' },
];

/** Dynamically loads a Google Font by injecting a <link> into <head>. */
function loadGoogleFont(fontName: string) {
    if (fontName === 'system-ui') return;
    const id = `gfont-${fontName.replace(/\s+/g, '-')}`;
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontName)}:wght@400;500;600;700&display=swap`;
    document.head.appendChild(link);
}

/** Preload all font options so dropdown previews work */
function preloadAllFonts() {
    FONT_OPTIONS.forEach(loadGoogleFont);
}

/* ── Scale a CSS rem/px radius down for the tiny mockup ───────────────────── */
function miniRadius(r: string): string {
    if (r === '0px' || r === '0') return '0px';
    const match = r.match(/^([\d.]+)(rem|px)$/);
    if (!match) return '2px';
    const [, num, unit] = match;
    if (unit === 'px') return `${Math.max(0, Math.round(parseFloat(num) * 0.25))}px`;
    // rem → scale down heavily for mini preview
    return `${Math.max(0, Math.round(parseFloat(num) * 3))}px`;
}

/* ── Miniature website mockup for picker grid ─────────────────────────────── */
function MiniSiteMockup({ theme, mode }: { theme: ThemePreset; mode: 'light' | 'dark' }) {
    const v = theme.cssVariables[mode];
    const bg = v['--background'];
    const fg = v['--foreground'];
    const pri = v['--primary'];
    const priFg = v['--primary-foreground'];
    const card = v['--card'];
    const border = v['--border'];
    const muted = v['--muted'];
    const accent = v['--accent'];
    const secondary = v['--secondary'];
    const mr = miniRadius(theme.radius);

    return (
        <div className="w-full aspect-[4/3] overflow-hidden" style={{ backgroundColor: bg, color: fg }}>
            {/* Nav */}
            <div className="flex items-center justify-between px-[6px] py-[3px]" style={{ borderBottom: `0.5px solid ${border}` }}>
                <div className="flex items-center gap-[3px]">
                    <div className="w-[5px] h-[5px]" style={{ backgroundColor: pri, borderRadius: mr }} />
                    <div className="w-[14px] h-[2px] rounded-full opacity-50" style={{ backgroundColor: fg }} />
                </div>
                <div className="flex items-center gap-[3px]">
                    <div className="w-[10px] h-[1.5px] rounded-full opacity-25" style={{ backgroundColor: fg }} />
                    <div className="h-[7px] w-[16px] flex items-center justify-center" style={{ backgroundColor: pri, borderRadius: mr }}>
                        <div className="w-[8px] h-[1.5px] rounded-full" style={{ backgroundColor: priFg, opacity: 0.85 }} />
                    </div>
                </div>
            </div>
            {/* Hero */}
            <div className="px-[6px] pt-[6px] pb-[4px]">
                <div className="w-[40px] h-[2.5px] rounded-full mb-[2px] opacity-80" style={{ backgroundColor: fg }} />
                <div className="w-[55px] h-[1.5px] rounded-full mb-[4px] opacity-25" style={{ backgroundColor: fg }} />
                <div className="flex gap-[3px]">
                    <div className="h-[8px] w-[22px] flex items-center justify-center" style={{ backgroundColor: pri, borderRadius: mr }}>
                        <div className="w-[10px] h-[1.5px] rounded-full" style={{ backgroundColor: priFg, opacity: 0.85 }} />
                    </div>
                    <div className="h-[8px] w-[18px] flex items-center justify-center" style={{ border: `0.5px solid ${border}`, borderRadius: mr }}>
                        <div className="w-[8px] h-[1.5px] rounded-full opacity-40" style={{ backgroundColor: fg }} />
                    </div>
                </div>
            </div>
            {/* Cards */}
            <div className="flex gap-[3px] px-[6px] pt-[2px]">
                {[{ bg: card, accent }, { bg: secondary, accent: pri }, { bg: muted, accent: border }].map((c, i) => (
                    <div key={i} className="flex-1 overflow-hidden" style={{ backgroundColor: c.bg, border: `0.5px solid ${border}`, borderRadius: mr }}>
                        <div className="w-full h-[10px]" style={{ backgroundColor: c.accent, opacity: 0.35 }} />
                        <div className="p-[3px]">
                            <div className="w-[16px] h-[1.5px] rounded-full opacity-50 mb-[2px]" style={{ backgroundColor: fg }} />
                            <div className="w-[10px] h-[1.5px] rounded-full opacity-20" style={{ backgroundColor: fg }} />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function getVars(theme: ThemePreset, mode: Mode, overrides: ThemeOverrides = {}) {
    const base = { ...theme.cssVariables[mode] };
    for (const [k, v] of Object.entries(overrides)) {
        if (k in base) base[k] = v;
    }
    return {
        bg: base['--background'],
        fg: base['--foreground'],
        pri: base['--primary'],
        priFg: base['--primary-foreground'],
        sec: base['--secondary'],
        secFg: base['--secondary-foreground'],
        card: base['--card'],
        cardFg: base['--card-foreground'],
        muted: base['--muted'],
        mutedFg: base['--muted-foreground'],
        accent: base['--accent'],
        accentFg: base['--accent-foreground'],
        border: base['--border'],
        destructive: base['--destructive'],
    };
}

type C = ReturnType<typeof getVars>;

const CHECKER_BG: React.CSSProperties = {
    backgroundImage:
        'linear-gradient(45deg,#333 25%,transparent 25%),' +
        'linear-gradient(-45deg,#333 25%,transparent 25%),' +
        'linear-gradient(45deg,transparent 75%,#333 75%),' +
        'linear-gradient(-45deg,transparent 75%,#333 75%)',
    backgroundSize: '8px 8px',
    backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0px',
    backgroundColor: '#1a1a1a',
};

/* ═══════════════════════════════════════════════════════════════════════════════
   THEME COLOR ROW — swatch + hex input, opens full ColorPicker in portal
   Matches the existing editor ColorRow UI pattern.
   ═══════════════════════════════════════════════════════════════════════════════ */
function ThemeColorRow({
    value,
    onChange,
    label,
}: {
    value: string;
    onChange: (v: string) => void;
    label: string;
}) {
    const swatchRef = useRef<HTMLDivElement>(null);
    const pickerRef = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);
    const openRef = useRef(false);
    const [pos, setPos] = useState({ top: 0, left: 0 });

    // Local hex editing
    const hex = value.replace('#', '').toUpperCase();
    const [hexDraft, setHexDraft] = useState(hex);
    const [hexFocused, setHexFocused] = useState(false);

    useEffect(() => {
        if (!hexFocused) setHexDraft(value.replace('#', '').toUpperCase());
    }, [value, hexFocused]);

    const commitHex = (h: string) => {
        if (h.length === 6 && /^[0-9A-F]{6}$/i.test(h)) {
            onChange(`#${h.toLowerCase()}`);
        }
    };

    const openPicker = () => {
        if (openRef.current) return;
        if (!swatchRef.current) return;
        const r = swatchRef.current.getBoundingClientRect();
        const pickerW = 272, gap = 8;
        // Position to the left of the swatch if there's room, else right
        let left = r.left - pickerW - gap;
        if (left < 8) left = r.left + r.width + gap;
        // Clamp vertically
        let top = r.top;
        const pickerH = 420;
        if (top + pickerH > window.innerHeight - 8) top = Math.max(8, window.innerHeight - pickerH - 8);
        setPos({ top, left });
        openRef.current = true;
        setOpen(true);
    };

    const closePicker = useCallback(() => {
        openRef.current = false;
        setOpen(false);
    }, []);

    // Outside-click detection
    useEffect(() => {
        if (!open) return;
        const onPointerDown = (e: PointerEvent) => {
            const target = e.target as Node;
            if (pickerRef.current?.contains(target)) return;
            if (swatchRef.current?.contains(target)) return;
            closePicker();
        };
        const raf = requestAnimationFrame(() => {
            document.addEventListener('pointerdown', onPointerDown, true);
        });
        return () => {
            cancelAnimationFrame(raf);
            document.removeEventListener('pointerdown', onPointerDown, true);
        };
    }, [open, closePicker]);

    return (
        <>
            <div className="flex items-center justify-between py-1">
                <span className="text-[11px] text-[#888]">{label}</span>
                <div className="flex items-center gap-1.5">
                    {/* Hex input */}
                    <div className="flex items-center h-[26px] px-1.5 bg-[#1a1a1a] rounded-md gap-0.5 focus-within:bg-[#222] transition-colors w-[76px]">
                        <span className="text-[#555] text-[10px] shrink-0">#</span>
                        <input
                            type="text"
                            value={hexFocused ? hexDraft : hex}
                            maxLength={6}
                            onChange={(e) => setHexDraft(e.target.value.toUpperCase().replace(/[^0-9A-F]/g, ''))}
                            onFocus={() => { setHexFocused(true); setHexDraft(hex); }}
                            onBlur={() => { setHexFocused(false); commitHex(hexDraft); }}
                            onKeyDown={(e) => {
                                e.stopPropagation();
                                if (e.key === 'Enter') { commitHex(hexDraft); (e.target as HTMLInputElement).blur(); }
                            }}
                            className="flex-1 bg-transparent text-[10px] text-[#ccc] font-mono outline-none min-w-0 placeholder:text-[#444]"
                        />
                    </div>
                    {/* Swatch */}
                    <div
                        ref={swatchRef}
                        onClick={openPicker}
                        className="relative w-[22px] h-[22px] rounded-md overflow-hidden cursor-pointer shrink-0 hover:opacity-80 transition-opacity border border-[#333]"
                    >
                        <div className="absolute inset-0" style={CHECKER_BG} />
                        <div className="absolute inset-0" style={{ backgroundColor: value }} />
                    </div>
                </div>
            </div>

            {/* Picker portal */}
            {open && typeof document !== 'undefined' && createPortal(
                <div
                    ref={pickerRef}
                    className="fixed z-[9999] w-[272px] bg-[#161616] border border-[#282828] rounded-xl shadow-2xl shadow-black/70"
                    style={{ top: pos.top, left: pos.left }}
                    onMouseDown={(e) => e.stopPropagation()}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                >
                    <ColorPicker value={value} onChange={onChange} onClose={closePicker} solidOnly />
                </div>,
                document.body
            )}
        </>
    );
}

/* ═══════════════════════════════════════════════════════════════════════════════
   FONT DROPDOWN — custom dropdown with per-option font previews
   ═══════════════════════════════════════════════════════════════════════════════ */
function FontDropdown({
    value,
    onChange,
}: {
    value: string;
    onChange: (v: string) => void;
}) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const close = (e: PointerEvent) => {
            if (!ref.current?.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener('pointerdown', close, true);
        return () => document.removeEventListener('pointerdown', close, true);
    }, [open]);

    return (
        <div ref={ref} className="relative">
            <button
                onClick={() => setOpen(!open)}
                className="w-full flex items-center justify-between bg-[#141414] border border-[#252525] rounded-lg px-3 py-2 text-white text-[12px] font-medium outline-none hover:border-[#333] transition-colors cursor-pointer"
            >
                <span style={{ fontFamily: `'${value}', sans-serif` }}>{value}</span>
                <svg className={`w-3 h-3 text-[#444] transition-transform ${open ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
                </svg>
            </button>
            {open && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-[#141414] border border-[#252525] rounded-lg shadow-xl shadow-black/60 overflow-hidden z-20 max-h-[240px] overflow-y-auto">
                    {FONT_OPTIONS.map((f) => (
                        <button
                            key={f}
                            onClick={() => { loadGoogleFont(f); onChange(f); setOpen(false); }}
                            className={`w-full text-left px-3 py-2 transition-colors flex items-center justify-between group ${
                                f === value
                                    ? 'bg-[#1e1e1e] text-white'
                                    : 'text-[#888] hover:text-white hover:bg-[#1a1a1a]'
                            }`}
                        >
                            <span className="text-[12px]" style={{ fontFamily: `'${f}', sans-serif` }}>
                                {f}
                            </span>
                            <span
                                className="text-[10px] text-[#444] group-hover:text-[#555]"
                                style={{ fontFamily: `'${f}', sans-serif` }}
                            >
                                Aa
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

/* ═══════════════════════════════════════════════════════════════════════════════
   DASHBOARD SPECIMENS
   ═══════════════════════════════════════════════════════════════════════════════ */

function NavSpecimen({ c, r }: { c: C; r: string }) {
    return (
        <div style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            <div className="flex items-center justify-between px-4 py-2.5">
                <div className="flex items-center gap-5">
                    <span className="text-[13px] font-bold tracking-tight" style={{ color: c.fg }}>Brand</span>
                    {['Home', 'Products', 'About'].map((item) => (
                        <span key={item} className="text-[11px] sp-link" style={{ color: c.mutedFg }}>{item}</span>
                    ))}
                </div>
                <div className="px-3 py-1 text-[10px] font-semibold sp-btn" style={{ backgroundColor: c.pri, color: c.priFg, borderRadius: r || '3px' }}>
                    Sign In
                </div>
            </div>
        </div>
    );
}

function TableSpecimen({ c, r }: { c: C; r: string }) {
    const rows = [
        { name: 'Project Alpha', status: 'Active', sColor: '#22c55e', date: 'Jan 15, 2025' },
        { name: 'Project Beta', status: 'Pending', sColor: '#f59e0b', date: 'Jan 12, 2025' },
        { name: 'Project Gamma', status: 'Draft', sColor: c.mutedFg, date: 'Jan 10, 2025' },
    ];
    return (
        <div style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            <div className="px-4 py-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: c.mutedFg }}>Table</span>
            </div>
            <table className="w-full">
                <thead>
                    <tr style={{ borderTop: `1px solid ${c.border}`, borderBottom: `1px solid ${c.border}` }}>
                        {['Name', 'Status', 'Date'].map((h) => (
                            <th key={h} className="text-left px-4 py-2 text-[10px] font-medium" style={{ color: c.mutedFg }}>{h}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row) => (
                        <tr key={row.name} className="sp-row-hover" style={{ borderBottom: `1px solid ${c.border}` }}>
                            <td className="px-4 py-2 text-[11px] font-medium" style={{ color: c.fg }}>{row.name}</td>
                            <td className="px-4 py-2">
                                <span className="px-1.5 py-0.5 text-[9px] font-semibold" style={{ backgroundColor: `${row.sColor}15`, color: row.sColor, borderRadius: r || '2px', border: `1px solid ${row.sColor}25` }}>
                                    {row.status}
                                </span>
                            </td>
                            <td className="px-4 py-2 text-[10px]" style={{ color: c.mutedFg }}>{row.date}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function TabsSpecimen({ c, r }: { c: C; r: string }) {
    return (
        <div style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            <div className="px-4 py-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: c.mutedFg }}>Tabs</span>
            </div>
            <div className="px-4" style={{ borderBottom: `1px solid ${c.border}` }}>
                <div className="flex">
                    {['Overview', 'Analytics', 'Reports', 'Settings'].map((tab, i) => (
                        <div key={tab} className="px-3 py-2 text-[11px] font-medium sp-tab" style={{ color: i === 0 ? c.fg : c.mutedFg, borderBottom: i === 0 ? `2px solid ${c.pri}` : '2px solid transparent' }}>
                            {tab}
                        </div>
                    ))}
                </div>
            </div>
            <div className="px-4 py-3">
                <p className="text-[10px] leading-relaxed" style={{ color: c.mutedFg }}>
                    Select a tab to view its content. Tabs help organize related information into separate views.
                </p>
            </div>
        </div>
    );
}

function AlertsSpecimen({ c, r }: { c: C; r: string }) {
    const items = [
        { color: c.pri, text: 'New features available. Check the changelog.' },
        { color: '#22c55e', text: 'Changes saved successfully.' },
        { color: '#f59e0b', text: 'Session expires in 5 minutes.' },
    ];
    return (
        <div style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            <div className="px-4 py-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: c.mutedFg }}>Alerts</span>
            </div>
            <div className="px-4 pb-3 space-y-2">
                {items.map((a, i) => (
                    <div key={i} className="flex items-center gap-2 px-3 py-2" style={{ backgroundColor: `${a.color}0d`, border: `1px solid ${a.color}22`, color: a.color, borderRadius: r || '3px' }}>
                        <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: a.color }} />
                        <span className="text-[10px] font-medium">{a.text}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}

function CardSpecimen({ c, r }: { c: C; r: string }) {
    return (
        <div style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            <div className="px-4 py-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: c.mutedFg }}>Card</span>
            </div>
            <div className="mx-4 h-20" style={{ backgroundColor: c.muted, borderRadius: r || '3px' }} />
            <div className="p-4">
                <div className="text-[13px] font-semibold mb-1" style={{ color: c.fg }}>Project Overview</div>
                <p className="text-[10px] leading-relaxed mb-3" style={{ color: c.mutedFg }}>
                    Track progress, milestones, and team performance metrics.
                </p>
                <div className="flex gap-2">
                    <div className="px-3 py-1 text-[10px] font-semibold" style={{ backgroundColor: c.pri, color: c.priFg, borderRadius: r || '3px' }}>View Details</div>
                    <div className="px-3 py-1 text-[10px] font-semibold" style={{ border: `1px solid ${c.border}`, color: c.fg, borderRadius: r || '3px' }}>Share</div>
                </div>
            </div>
        </div>
    );
}

function ButtonsSpecimen({ c, r }: { c: C; r: string }) {
    return (
        <div style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            <div className="px-4 py-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: c.mutedFg }}>Buttons</span>
            </div>
            <div className="px-4 pb-3 flex flex-wrap gap-1.5">
                <div className="px-2.5 py-1 text-[10px] font-semibold sp-btn" style={{ backgroundColor: c.pri, color: c.priFg, borderRadius: r || '3px' }}>Primary</div>
                <div className="px-2.5 py-1 text-[10px] font-semibold sp-btn" style={{ backgroundColor: c.sec, color: c.secFg, borderRadius: r || '3px' }}>Secondary</div>
                <div className="px-2.5 py-1 text-[10px] font-semibold sp-btn sp-btn-outline" style={{ border: `1px solid ${c.border}`, color: c.fg, borderRadius: r || '3px' }}>Outline</div>
                <div className="px-2.5 py-1 text-[10px] font-semibold sp-btn" style={{ backgroundColor: c.destructive, color: '#fff', borderRadius: r || '3px' }}>Delete</div>
                <div className="px-2.5 py-1 text-[10px] font-semibold sp-btn sp-btn-ghost" style={{ color: c.mutedFg }}>Ghost</div>
            </div>
        </div>
    );
}

function InputsSpecimen({ c, r }: { c: C; r: string }) {
    return (
        <div style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            <div className="px-4 py-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: c.mutedFg }}>Inputs</span>
            </div>
            <div className="px-4 pb-3 space-y-2.5">
                <div>
                    <label className="text-[10px] font-medium mb-1 block" style={{ color: c.fg }}>Name</label>
                    <div className="px-2.5 py-1.5 text-[11px] sp-input-focus" style={{ backgroundColor: c.bg, border: `1px solid ${c.border}`, color: c.mutedFg, borderRadius: r || '3px', transition: 'border-color 0.15s, box-shadow 0.15s' }}>
                        <input type="text" placeholder="Enter your name..." className="bg-transparent outline-none w-full text-inherit" style={{ fontSize: 'inherit', color: 'inherit' }} />
                    </div>
                </div>
                <div>
                    <label className="text-[10px] font-medium mb-1 block" style={{ color: c.fg }}>Role</label>
                    <div className="px-2.5 py-1.5 text-[11px] flex justify-between" style={{ backgroundColor: c.bg, border: `1px solid ${c.border}`, color: c.mutedFg, borderRadius: r || '3px' }}>
                        <span>Select role</span>
                        <svg className="w-3 h-3" viewBox="0 0 20 20" fill="currentColor" style={{ color: c.mutedFg }}><path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" /></svg>
                    </div>
                </div>
            </div>
        </div>
    );
}

function ToggleBadgeSpecimen({ c, r }: { c: C; r: string }) {
    return (
        <div style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            <div className="px-4 py-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: c.mutedFg }}>Controls</span>
            </div>
            <div className="px-4 pb-3 space-y-3">
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px]" style={{ color: c.fg }}>Two-factor authentication</span>
                        <div className="w-8 h-[18px] rounded-full relative sp-toggle" style={{ backgroundColor: c.pri }}>
                            <div className="w-3.5 h-3.5 rounded-full bg-white absolute top-[2px] right-[2px]" />
                        </div>
                    </div>
                    <div className="flex items-center justify-between">
                        <span className="text-[11px]" style={{ color: c.fg }}>Email notifications</span>
                        <div className="w-8 h-[18px] rounded-full relative sp-toggle" style={{ backgroundColor: c.muted, border: `1px solid ${c.border}` }}>
                            <div className="w-3.5 h-3.5 rounded-full absolute top-[1px] left-[2px]" style={{ backgroundColor: c.mutedFg }} />
                        </div>
                    </div>
                </div>
                <div style={{ borderTop: `1px solid ${c.border}` }} />
                <div className="flex flex-wrap gap-1.5">
                    <span className="px-2 py-0.5 text-[9px] font-semibold" style={{ backgroundColor: c.pri, color: c.priFg, borderRadius: '9999px' }}>Badge</span>
                    <span className="px-2 py-0.5 text-[9px] font-semibold" style={{ backgroundColor: c.sec, color: c.secFg, borderRadius: '9999px' }}>Secondary</span>
                    <span className="px-2 py-0.5 text-[9px] font-semibold" style={{ border: `1px solid ${c.border}`, color: c.fg, borderRadius: '9999px' }}>Outline</span>
                    <span className="px-2 py-0.5 text-[9px] font-semibold" style={{ backgroundColor: `${c.destructive}18`, color: c.destructive, borderRadius: '9999px' }}>Error</span>
                </div>
                <div style={{ borderTop: `1px solid ${c.border}` }} />
                <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                        <div className="w-3.5 h-3.5 flex items-center justify-center" style={{ backgroundColor: c.pri, borderRadius: '3px' }}>
                            <svg className="w-2.5 h-2.5" viewBox="0 0 20 20" fill={c.priFg}><path fillRule="evenodd" d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z" clipRule="evenodd" /></svg>
                        </div>
                        <span className="text-[10px]" style={{ color: c.fg }}>Accept terms and conditions</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="w-3.5 h-3.5 rounded-full flex items-center justify-center" style={{ border: `2px solid ${c.pri}` }}>
                            <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: c.pri }} />
                        </div>
                        <span className="text-[10px]" style={{ color: c.fg }}>Option selected</span>
                    </div>
                </div>
            </div>
        </div>
    );
}

function ChartSpecimen({ c, r }: { c: C; r: string }) {
    const barData = [
        { month: 'Jan', d: 45, m: 30 },
        { month: 'Feb', d: 65, m: 25 },
        { month: 'Mar', d: 55, m: 40 },
        { month: 'Apr', d: 80, m: 35 },
        { month: 'May', d: 70, m: 55 },
        { month: 'Jun', d: 90, m: 45 },
    ];
    const max = 100;

    // Line chart SVG path
    const lineData = [30, 45, 38, 62, 55, 78, 65, 82, 75, 90, 85, 95];
    const lineW = 320, lineH = 60;
    const linePoints = lineData.map((v, i) => `${(i / (lineData.length - 1)) * lineW},${lineH - (v / 100) * lineH}`).join(' ');
    const areaPath = `M0,${lineH} L${linePoints} L${lineW},${lineH} Z`;

    return (
        <div style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            {/* Bar chart */}
            <div className="px-4 py-2.5 flex items-center justify-between">
                <div>
                    <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: c.mutedFg }}>Traffic</span>
                    <div className="text-[12px] font-semibold mt-0.5" style={{ color: c.fg }}>Desktop vs Mobile</div>
                </div>
                <div className="flex gap-1">
                    <div className="px-2 py-0.5 text-[9px] font-medium sp-btn" style={{ backgroundColor: c.muted, color: c.fg, borderRadius: r || '3px' }}>6M</div>
                    <div className="px-2 py-0.5 text-[9px] font-medium sp-btn sp-btn-ghost" style={{ color: c.mutedFg }}>12M</div>
                </div>
            </div>
            <div className="px-4 pb-3">
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: '80px' }}>
                    {barData.map((d, i) => (
                        <div key={i} style={{ flex: 1, display: 'flex', alignItems: 'flex-end', gap: '2px', height: '100%' }}>
                            <div className="sp-bar" style={{ flex: 1, height: `${(d.d / max) * 100}%`, backgroundColor: c.pri, borderRadius: `${r || '2px'} ${r || '2px'} 0 0`, opacity: 0.9, minHeight: '4px' }} />
                            <div className="sp-bar" style={{ flex: 1, height: `${(d.m / max) * 100}%`, backgroundColor: c.accent, borderRadius: `${r || '2px'} ${r || '2px'} 0 0`, opacity: 0.5, minHeight: '4px' }} />
                        </div>
                    ))}
                </div>
                <div className="flex mt-1.5">
                    {barData.map((d) => (
                        <div key={d.month} className="flex-1 text-center text-[8px]" style={{ color: c.mutedFg }}>{d.month}</div>
                    ))}
                </div>
                <div className="flex items-center gap-3 mt-2">
                    <div className="flex items-center gap-1">
                        <div className="w-2 h-2 rounded-sm" style={{ backgroundColor: c.pri }} />
                        <span className="text-[9px]" style={{ color: c.mutedFg }}>Desktop</span>
                    </div>
                    <div className="flex items-center gap-1">
                        <div className="w-2 h-2 rounded-sm" style={{ backgroundColor: c.accent, opacity: 0.5 }} />
                        <span className="text-[9px]" style={{ color: c.mutedFg }}>Mobile</span>
                    </div>
                </div>
            </div>

            {/* Separator */}
            <div style={{ borderTop: `1px solid ${c.border}` }} />

            {/* Area/Line chart */}
            <div className="px-4 py-2.5 flex items-center justify-between">
                <div>
                    <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: c.mutedFg }}>Revenue</span>
                    <div className="text-[12px] font-semibold mt-0.5" style={{ color: c.fg }}>$24,580 <span className="text-[9px] font-normal" style={{ color: '#22c55e' }}>↑ 12.5%</span></div>
                </div>
            </div>
            <div className="px-4 pb-3">
                <svg viewBox={`0 0 ${lineW} ${lineH}`} className="w-full" style={{ height: '60px' }} preserveAspectRatio="none">
                    <defs>
                        <linearGradient id={`area-grad-${c.pri.replace('#','')}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={c.pri} stopOpacity="0.3" />
                            <stop offset="100%" stopColor={c.pri} stopOpacity="0.02" />
                        </linearGradient>
                    </defs>
                    {/* Grid lines */}
                    {[0, 0.25, 0.5, 0.75, 1].map((pct) => (
                        <line key={pct} x1="0" y1={lineH * pct} x2={lineW} y2={lineH * pct} stroke={c.border} strokeWidth="0.5" strokeDasharray="4 4" />
                    ))}
                    {/* Area fill */}
                    <path d={areaPath} fill={`url(#area-grad-${c.pri.replace('#','')})`} />
                    {/* Line */}
                    <polyline points={linePoints} fill="none" stroke={c.pri} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
                    {/* Dots on line */}
                    {lineData.map((v, i) => (
                        <circle key={i} cx={(i / (lineData.length - 1)) * lineW} cy={lineH - (v / 100) * lineH} r="2.5" fill={c.card} stroke={c.pri} strokeWidth="1.5" />
                    ))}
                </svg>
                <div className="flex justify-between mt-1">
                    {['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Nov'].map((m) => (
                        <span key={m} className="text-[7px]" style={{ color: c.mutedFg }}>{m}</span>
                    ))}
                </div>
            </div>
        </div>
    );
}

function AuthFormSpecimen({ c, r }: { c: C; r: string }) {
    return (
        <div style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            <div className="p-4">
                <div className="text-[13px] font-semibold mb-0.5" style={{ color: c.fg }}>Create an account</div>
                <div className="text-[10px] mb-3" style={{ color: c.mutedFg }}>Enter your email to get started</div>
                <div className="flex gap-2 mb-3">
                    {['Github', 'Google'].map((p) => (
                        <div key={p} className="flex-1 py-1.5 text-center text-[10px] font-medium" style={{ border: `1px solid ${c.border}`, color: c.fg, borderRadius: r || '3px' }}>
                            {p}
                        </div>
                    ))}
                </div>
                <div className="flex items-center gap-2 mb-3">
                    <div className="flex-1 h-px" style={{ backgroundColor: c.border }} />
                    <span className="text-[8px] uppercase tracking-wider" style={{ color: c.mutedFg }}>Or continue with</span>
                    <div className="flex-1 h-px" style={{ backgroundColor: c.border }} />
                </div>
                <div className="space-y-2 mb-3">
                    <div>
                        <label className="text-[10px] font-medium mb-1 block" style={{ color: c.fg }}>Email</label>
                        <div className="px-2.5 py-1.5 text-[10px]" style={{ backgroundColor: c.bg, border: `1px solid ${c.border}`, color: c.mutedFg, borderRadius: r || '3px' }}>m@example.com</div>
                    </div>
                    <div>
                        <label className="text-[10px] font-medium mb-1 block" style={{ color: c.fg }}>Password</label>
                        <div className="px-2.5 py-1.5 text-[10px]" style={{ backgroundColor: c.bg, border: `1px solid ${c.border}`, color: c.mutedFg, borderRadius: r || '3px' }}>
                            {'●'.repeat(8)}
                        </div>
                    </div>
                </div>
                <div className="py-1.5 text-center text-[10px] font-semibold" style={{ backgroundColor: c.pri, color: c.priFg, borderRadius: r || '3px' }}>
                    Create account
                </div>
            </div>
        </div>
    );
}

/* ═══════════════════════════════════════════════════════════════════════════════
   LANDING PAGE SPECIMENS
   ═══════════════════════════════════════════════════════════════════════════════ */

function HeroSpecimen({ c, r }: { c: C; r: string }) {
    return (
        <div style={{ backgroundColor: c.bg, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            {/* Navbar */}
            <div className="flex items-center justify-between px-5 py-3" style={{ borderBottom: `1px solid ${c.border}` }}>
                <div className="flex items-center gap-4">
                    <div className="w-5 h-5 flex items-center justify-center font-bold text-[10px]" style={{ backgroundColor: c.pri, color: c.priFg, borderRadius: r || '3px' }}>A</div>
                    <span className="text-[12px] font-bold" style={{ color: c.fg }}>Acme Inc</span>
                </div>
                <div className="flex items-center gap-4">
                    {['Features', 'Pricing', 'Blog', 'Docs'].map((l) => (
                        <span key={l} className="text-[10px]" style={{ color: c.mutedFg }}>{l}</span>
                    ))}
                    <div className="px-2.5 py-1 text-[9px] font-semibold" style={{ backgroundColor: c.pri, color: c.priFg, borderRadius: r || '3px' }}>
                        Get Started
                    </div>
                </div>
            </div>
            {/* Hero content */}
            <div className="px-5 pt-10 pb-8 text-center">
                <div className="inline-block px-3 py-1 text-[8px] font-semibold mb-4" style={{ backgroundColor: `${c.pri}15`, color: c.pri, borderRadius: '9999px', border: `1px solid ${c.pri}25` }}>
                    ✨ Launching v2.0 — See what&apos;s new
                </div>
                <h1 className="text-[26px] font-extrabold leading-[1.15] mb-3 tracking-tight" style={{ color: c.fg }}>
                    Build faster.<br />Ship smarter.
                </h1>
                <p className="text-[11px] leading-relaxed max-w-[280px] mx-auto mb-5" style={{ color: c.mutedFg }}>
                    The modern platform for teams who want to move fast without breaking things. From prototype to production in minutes.
                </p>
                <div className="flex justify-center gap-2.5 mb-6">
                    <div className="px-5 py-2 text-[10px] font-semibold" style={{ backgroundColor: c.pri, color: c.priFg, borderRadius: r || '3px' }}>
                        Start Free Trial →
                    </div>
                    <div className="px-5 py-2 text-[10px] font-semibold" style={{ border: `1px solid ${c.border}`, color: c.fg, borderRadius: r || '3px' }}>
                        Watch Demo
                    </div>
                </div>
                {/* Logos row */}
                <div className="pt-4" style={{ borderTop: `1px solid ${c.border}` }}>
                    <div className="text-[8px] uppercase tracking-widest mb-3" style={{ color: c.mutedFg }}>Trusted by teams at</div>
                    <div className="flex items-center justify-center gap-6">
                        {['Vercel', 'Stripe', 'Notion', 'Linear', 'Figma'].map((brand) => (
                            <span key={brand} className="text-[11px] font-bold tracking-tight" style={{ color: c.mutedFg, opacity: 0.5 }}>{brand}</span>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

function FeatureGridSpecimen({ c, r }: { c: C; r: string }) {
    const features = [
        { icon: <svg viewBox="0 0 24 24" fill="none" stroke={c.pri} strokeWidth="2" className="w-4 h-4"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" /></svg>, title: 'Lightning Fast', desc: 'Sub-second deploys with edge caching and global CDN.' },
        { icon: <svg viewBox="0 0 24 24" fill="none" stroke={c.pri} strokeWidth="2" className="w-4 h-4"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>, title: 'Secure by Default', desc: 'Enterprise-grade encryption and SOC 2 compliance.' },
        { icon: <svg viewBox="0 0 24 24" fill="none" stroke={c.pri} strokeWidth="2" className="w-4 h-4"><path d="M12 20V10M6 20V4M18 20v-6" /></svg>, title: 'Analytics', desc: 'Real-time metrics and custom dashboards.' },
        { icon: <svg viewBox="0 0 24 24" fill="none" stroke={c.pri} strokeWidth="2" className="w-4 h-4"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>, title: 'Customizable', desc: 'Tailor every aspect to match your brand.' },
        { icon: <svg viewBox="0 0 24 24" fill="none" stroke={c.pri} strokeWidth="2" className="w-4 h-4"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>, title: 'Team Ready', desc: 'Collaborate in real-time with role-based access.' },
        { icon: <svg viewBox="0 0 24 24" fill="none" stroke={c.pri} strokeWidth="2" className="w-4 h-4"><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></svg>, title: 'API First', desc: 'RESTful APIs with SDKs in every language.' },
    ];
    return (
        <div style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            <div className="px-5 pt-4 pb-2 text-center">
                <div className="text-[14px] font-bold mb-1" style={{ color: c.fg }}>Everything you need</div>
                <div className="text-[10px]" style={{ color: c.mutedFg }}>Powerful features to help you build and scale</div>
            </div>
            <div className="px-4 pb-4 grid grid-cols-3 gap-2.5">
                {features.map((f) => (
                    <div key={f.title} className="p-3" style={{ backgroundColor: c.bg, borderRadius: r || '3px', border: `1px solid ${c.border}` }}>
                        <div className="w-7 h-7 flex items-center justify-center mb-2.5" style={{ backgroundColor: `${c.pri}12`, borderRadius: r || '3px' }}>
                            {f.icon}
                        </div>
                        <div className="text-[11px] font-semibold mb-1" style={{ color: c.fg }}>{f.title}</div>
                        <div className="text-[9px] leading-relaxed" style={{ color: c.mutedFg }}>{f.desc}</div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function PricingSpecimen({ c, r }: { c: C; r: string }) {
    const plans = [
        { name: 'Starter', price: '$9', desc: 'For individuals', features: ['5 projects', '1 GB storage', 'Community support', 'Basic analytics'], popular: false },
        { name: 'Pro', price: '$29', desc: 'For growing teams', features: ['Unlimited projects', '50 GB storage', 'Priority support', 'Advanced analytics', 'Custom domains'], popular: true },
        { name: 'Enterprise', price: '$99', desc: 'For organizations', features: ['Everything in Pro', 'SSO & SAML', 'Dedicated account', '99.99% SLA', 'Audit logs'], popular: false },
    ];
    return (
        <div style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            <div className="px-5 pt-4 pb-2 text-center">
                <div className="text-[14px] font-bold mb-1" style={{ color: c.fg }}>Simple pricing</div>
                <div className="text-[10px]" style={{ color: c.mutedFg }}>No hidden fees. Upgrade or downgrade at any time.</div>
            </div>
            <div className="px-4 pb-4 grid grid-cols-3 gap-2.5">
                {plans.map((plan) => (
                    <div
                        key={plan.name}
                        className="p-3.5 flex flex-col relative"
                        style={{
                            backgroundColor: plan.popular ? `${c.pri}08` : c.bg,
                            borderRadius: r || '3px',
                            border: plan.popular ? `2px solid ${c.pri}` : `1px solid ${c.border}`,
                        }}
                    >
                        {plan.popular && (
                            <div className="absolute -top-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 text-[7px] font-bold uppercase tracking-wide" style={{ backgroundColor: c.pri, color: c.priFg, borderRadius: '9999px' }}>
                                Most Popular
                            </div>
                        )}
                        <div className="text-[10px] font-semibold mb-1" style={{ color: c.mutedFg }}>{plan.name}</div>
                        <div className="mb-0.5">
                            <span className="text-[22px] font-extrabold" style={{ color: c.fg }}>{plan.price}</span>
                            <span className="text-[9px] font-normal" style={{ color: c.mutedFg }}>/month</span>
                        </div>
                        <div className="text-[8px] mb-3" style={{ color: c.mutedFg }}>{plan.desc}</div>
                        <div
                            className="py-1.5 text-center text-[9px] font-semibold mb-3"
                            style={{
                                backgroundColor: plan.popular ? c.pri : 'transparent',
                                color: plan.popular ? c.priFg : c.fg,
                                border: plan.popular ? 'none' : `1px solid ${c.border}`,
                                borderRadius: r || '3px',
                            }}
                        >
                            {plan.popular ? 'Get Started →' : 'Choose Plan'}
                        </div>
                        <div className="space-y-1.5 flex-1">
                            {plan.features.map((f) => (
                                <div key={f} className="flex items-center gap-1.5">
                                    <svg className="w-2.5 h-2.5 flex-shrink-0" viewBox="0 0 20 20" fill={c.pri}><path fillRule="evenodd" d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z" clipRule="evenodd" /></svg>
                                    <span className="text-[8px]" style={{ color: c.fg }}>{f}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function TestimonialSpecimen({ c, r }: { c: C; r: string }) {
    const items = [
        { name: 'Sarah Chen', role: 'CTO at Vercel', quote: 'This changed how our team ships products. The DX is genuinely world-class.', initials: 'SC' },
        { name: 'Marcus Johnson', role: 'Lead Dev at Stripe', quote: 'Finally, a tool that gets out of your way and just works. Our deploy time dropped 80%.', initials: 'MJ' },
        { name: 'Emily Rodriguez', role: 'Founder at Linear', quote: 'We migrated our entire stack in a weekend. Zero downtime, zero drama.', initials: 'ER' },
    ];
    return (
        <div style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            <div className="px-5 pt-4 pb-2 text-center">
                <div className="text-[14px] font-bold mb-1" style={{ color: c.fg }}>Loved by developers</div>
                <div className="text-[10px]" style={{ color: c.mutedFg }}>See what our users have to say</div>
            </div>
            <div className="px-4 pb-4 grid grid-cols-3 gap-2.5">
                {items.map((t) => (
                    <div key={t.name} className="p-3" style={{ backgroundColor: c.bg, borderRadius: r || '3px', border: `1px solid ${c.border}` }}>
                        {/* Star rating */}
                        <div className="flex gap-0.5 mb-2">
                            {[...Array(5)].map((_, i) => (
                                <svg key={i} className="w-2.5 h-2.5" viewBox="0 0 20 20" fill={c.pri}><path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" /></svg>
                            ))}
                        </div>
                        <p className="text-[9px] leading-relaxed mb-3" style={{ color: c.fg }}>
                            &ldquo;{t.quote}&rdquo;
                        </p>
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full flex items-center justify-center text-[8px] font-bold" style={{ backgroundColor: c.pri, color: c.priFg }}>{t.initials}</div>
                            <div>
                                <div className="text-[9px] font-semibold" style={{ color: c.fg }}>{t.name}</div>
                                <div className="text-[8px]" style={{ color: c.mutedFg }}>{t.role}</div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function StatsSpecimen({ c, r }: { c: C; r: string }) {
    const stats = [
        { value: '10K+', label: 'Active users', sub: '↑ 32% this quarter' },
        { value: '99.9%', label: 'Uptime SLA', sub: 'Enterprise-grade' },
        { value: '150ms', label: 'Avg response', sub: 'P95 globally' },
        { value: '50+', label: 'Integrations', sub: 'And growing' },
    ];
    return (
        <div style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            <div className="px-4 pb-4 pt-4 grid grid-cols-4 gap-2">
                {stats.map((s) => (
                    <div key={s.label} className="text-center p-3" style={{ backgroundColor: c.bg, borderRadius: r || '3px', border: `1px solid ${c.border}` }}>
                        <div className="text-[18px] font-extrabold mb-0.5" style={{ color: c.pri }}>{s.value}</div>
                        <div className="text-[9px] font-semibold mb-0.5" style={{ color: c.fg }}>{s.label}</div>
                        <div className="text-[7px]" style={{ color: c.mutedFg }}>{s.sub}</div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function CTASpecimen({ c, r }: { c: C; r: string }) {
    return (
        <div style={{ backgroundColor: c.pri, borderRadius: r, overflow: 'hidden', position: 'relative' }}>
            {/* Decorative circles */}
            <div className="absolute -top-6 -right-6 w-20 h-20 rounded-full" style={{ backgroundColor: c.priFg, opacity: 0.05 }} />
            <div className="absolute -bottom-4 -left-4 w-14 h-14 rounded-full" style={{ backgroundColor: c.priFg, opacity: 0.05 }} />
            <div className="relative px-6 py-6 text-center">
                <div className="text-[16px] font-bold mb-1.5" style={{ color: c.priFg }}>Ready to get started?</div>
                <div className="text-[10px] mb-4" style={{ color: c.priFg, opacity: 0.8 }}>
                    Join thousands of teams already building with us. Free for 14 days.
                </div>
                <div className="flex justify-center gap-2.5">
                    <div className="px-5 py-2 text-[10px] font-semibold" style={{ backgroundColor: c.priFg, color: c.pri, borderRadius: r || '3px' }}>
                        Start Building →
                    </div>
                    <div className="px-5 py-2 text-[10px] font-semibold" style={{ border: `1px solid ${c.priFg}40`, color: c.priFg, borderRadius: r || '3px' }}>
                        Talk to Sales
                    </div>
                </div>
            </div>
        </div>
    );
}

function FAQSpecimen({ c, r }: { c: C; r: string }) {
    const items = [
        { q: 'How does the free trial work?', a: 'You get full access to all Pro features for 14 days. No credit card required.' },
        { q: 'Can I change plans later?', a: 'Yes, you can upgrade or downgrade at any time. Changes take effect immediately.' },
        { q: 'Is there a setup fee?', a: 'No. You only pay for your subscription. Setup, migrations, and onboarding are free.' },
    ];
    return (
        <div style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            <div className="px-5 pt-4 pb-2 text-center">
                <div className="text-[14px] font-bold mb-1" style={{ color: c.fg }}>FAQ</div>
                <div className="text-[10px]" style={{ color: c.mutedFg }}>Common questions answered</div>
            </div>
            <div className="px-4 pb-4 space-y-2">
                {items.map((item, i) => (
                    <div key={i} className="p-3" style={{ backgroundColor: c.bg, borderRadius: r || '3px', border: `1px solid ${c.border}` }}>
                        <div className="flex items-center justify-between mb-1.5">
                            <div className="text-[10px] font-semibold" style={{ color: c.fg }}>{item.q}</div>
                            <svg className="w-3 h-3 flex-shrink-0" viewBox="0 0 20 20" fill={c.mutedFg}><path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" /></svg>
                        </div>
                        <div className="text-[9px] leading-relaxed" style={{ color: c.mutedFg }}>{item.a}</div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function NewsletterSpecimen({ c, r }: { c: C; r: string }) {
    return (
        <div style={{ backgroundColor: c.muted, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            <div className="px-5 py-5 flex items-center gap-5">
                <div className="flex-1">
                    <div className="text-[13px] font-bold mb-1" style={{ color: c.fg }}>Stay in the loop</div>
                    <div className="text-[9px]" style={{ color: c.mutedFg }}>Get product updates and engineering blog posts in your inbox.</div>
                </div>
                <div className="flex gap-1.5 flex-shrink-0">
                    <div className="px-3 py-1.5 text-[10px] w-[140px]" style={{ backgroundColor: c.bg, border: `1px solid ${c.border}`, color: c.mutedFg, borderRadius: r || '3px' }}>
                        you@company.com
                    </div>
                    <div className="px-3 py-1.5 text-[10px] font-semibold" style={{ backgroundColor: c.pri, color: c.priFg, borderRadius: r || '3px' }}>
                        Subscribe
                    </div>
                </div>
            </div>
        </div>
    );
}

function FooterSpecimen({ c, r }: { c: C; r: string }) {
    const cols = [
        { title: 'Product', links: ['Features', 'Pricing', 'Changelog', 'Integrations'] },
        { title: 'Company', links: ['About', 'Blog', 'Careers', 'Press'] },
        { title: 'Resources', links: ['Docs', 'Guides', 'API Reference', 'Status'] },
        { title: 'Legal', links: ['Privacy', 'Terms', 'DPA', 'Security'] },
    ];
    return (
        <div style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: r, overflow: 'hidden' }}>
            <div className="px-5 py-5">
                <div className="flex gap-5 mb-5">
                    {/* Brand column */}
                    <div className="w-[120px] flex-shrink-0">
                        <div className="flex items-center gap-2 mb-2">
                            <div className="w-5 h-5 flex items-center justify-center font-bold text-[9px]" style={{ backgroundColor: c.pri, color: c.priFg, borderRadius: r || '3px' }}>A</div>
                            <span className="text-[11px] font-bold" style={{ color: c.fg }}>Acme Inc</span>
                        </div>
                        <div className="text-[8px] leading-relaxed mb-3" style={{ color: c.mutedFg }}>
                            Build faster. Ship smarter. The developer platform for modern teams.
                        </div>
                        {/* Social icons */}
                        <div className="flex gap-2">
                            {['𝕏', 'in', 'gh'].map((icon) => (
                                <div key={icon} className="w-5 h-5 flex items-center justify-center text-[8px] font-bold" style={{ backgroundColor: c.muted, color: c.mutedFg, borderRadius: r || '3px', border: `1px solid ${c.border}` }}>
                                    {icon}
                                </div>
                            ))}
                        </div>
                    </div>
                    {/* Link columns */}
                    {cols.map((col) => (
                        <div key={col.title} className="flex-1">
                            <div className="text-[8px] font-semibold uppercase tracking-wider mb-2" style={{ color: c.fg }}>{col.title}</div>
                            <div className="space-y-1.5">
                                {col.links.map((link) => (
                                    <div key={link} className="text-[9px]" style={{ color: c.mutedFg }}>{link}</div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
                <div className="pt-3 flex items-center justify-between" style={{ borderTop: `1px solid ${c.border}` }}>
                    <span className="text-[8px]" style={{ color: c.mutedFg }}>&copy; 2025 Acme Inc. All rights reserved.</span>
                    <div className="flex gap-3">
                        {['Privacy', 'Terms', 'Cookies'].map((l) => (
                            <span key={l} className="text-[8px]" style={{ color: c.mutedFg }}>{l}</span>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

/* ═══════════════════════════════════════════════════════════════════════════════
   APP SIDEBAR SPECIMEN — renders a mini sidebar nav on the left of dashboard view
   ═══════════════════════════════════════════════════════════════════════════════ */
function SidebarSpecimen({ c, r }: { c: C; r: string }) {
    const navItems = [
        { icon: <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>, label: 'Dashboard', active: true },
        { icon: <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20V10M6 20V4M18 20v-6" /></svg>, label: 'Analytics', active: false },
        { icon: <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>, label: 'Users', active: false },
        { icon: <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="20" height="14" rx="2" /><line x1="8" y1="21" x2="16" y2="21" /><line x1="12" y1="17" x2="12" y2="21" /></svg>, label: 'Projects', active: false },
        { icon: <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></svg>, label: 'Documents', active: false },
        { icon: <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" /></svg>, label: 'Messages', active: false, badge: 3 },
    ];
    const bottomItems = [
        { icon: <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>, label: 'Settings' },
        { icon: <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>, label: 'Log out' },
    ];

    return (
        <div className="flex flex-col h-full" style={{ backgroundColor: c.card, borderRight: `1px solid ${c.border}` }}>
            {/* Brand */}
            <div className="px-3 py-3 flex items-center gap-2" style={{ borderBottom: `1px solid ${c.border}` }}>
                <div className="w-6 h-6 flex items-center justify-center font-bold text-[10px]" style={{ backgroundColor: c.pri, color: c.priFg, borderRadius: r || '3px' }}>A</div>
                <div>
                    <div className="text-[11px] font-bold" style={{ color: c.fg }}>Acme Inc</div>
                    <div className="text-[8px]" style={{ color: c.mutedFg }}>Enterprise</div>
                </div>
            </div>

            {/* Search */}
            <div className="px-3 py-2">
                <div className="flex items-center gap-1.5 px-2 py-1.5 sp-input-focus" style={{ backgroundColor: c.bg, border: `1px solid ${c.border}`, borderRadius: r || '3px', transition: 'border-color 0.15s' }}>
                    <svg className="w-3 h-3 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke={c.mutedFg} strokeWidth="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
                    <input type="text" placeholder="Search..." className="bg-transparent outline-none text-[9px] w-full" style={{ color: c.mutedFg }} />
                </div>
            </div>

            {/* Nav items */}
            <div className="flex-1 px-2 py-1 space-y-0.5 overflow-y-auto">
                <div className="px-2 pt-1 pb-1.5">
                    <span className="text-[8px] font-semibold uppercase tracking-widest" style={{ color: c.mutedFg }}>Menu</span>
                </div>
                {navItems.map((item) => (
                    <div
                        key={item.label}
                        className="flex items-center gap-2 px-2 py-1.5 sp-row-hover"
                        style={{
                            backgroundColor: item.active ? `${c.pri}12` : 'transparent',
                            color: item.active ? c.pri : c.mutedFg,
                            borderRadius: r || '3px',
                        }}
                    >
                        {item.icon}
                        <span className="text-[10px] font-medium flex-1">{item.label}</span>
                        {item.badge && (
                            <span className="min-w-[16px] h-[16px] flex items-center justify-center text-[8px] font-bold" style={{ backgroundColor: c.destructive, color: '#fff', borderRadius: '9999px' }}>
                                {item.badge}
                            </span>
                        )}
                    </div>
                ))}
            </div>

            {/* Bottom items */}
            <div className="px-2 py-2 space-y-0.5" style={{ borderTop: `1px solid ${c.border}` }}>
                {bottomItems.map((item) => (
                    <div
                        key={item.label}
                        className="flex items-center gap-2 px-2 py-1.5 sp-row-hover"
                        style={{ color: c.mutedFg, borderRadius: r || '3px' }}
                    >
                        {item.icon}
                        <span className="text-[10px] font-medium">{item.label}</span>
                    </div>
                ))}
            </div>

            {/* User */}
            <div className="px-3 py-2.5" style={{ borderTop: `1px solid ${c.border}` }}>
                <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-bold" style={{ backgroundColor: c.sec, color: c.secFg }}>JD</div>
                    <div className="flex-1 min-w-0">
                        <div className="text-[10px] font-medium truncate" style={{ color: c.fg }}>John Doe</div>
                        <div className="text-[8px] truncate" style={{ color: c.mutedFg }}>john@acme.com</div>
                    </div>
                </div>
            </div>
        </div>
    );
}

/* ═══════════════════════════════════════════════════════════════════════════════
   COLOR PALETTE DROPDOWN — apply another theme's colors without changing font/radius
   ═══════════════════════════════════════════════════════════════════════════════ */
function ColorPaletteDropdown({ activeThemeId, mode, onApplyColors }: { activeThemeId: string; mode: Mode; onApplyColors: (themeId: string) => void }) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const onClickOut = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener('mousedown', onClickOut);
        return () => document.removeEventListener('mousedown', onClickOut);
    }, [open]);

    return (
        <div className="relative mb-3" ref={ref}>
            <div className="text-[9px] font-semibold text-[#444] uppercase tracking-widest mb-1.5">Color Palette</div>
            <button
                type="button"
                onClick={() => setOpen(!open)}
                className="w-full flex items-center gap-2 bg-[#141414] border border-[#252525] rounded-lg px-2.5 py-1.5 text-left hover:border-[#333] transition-colors"
            >
                {(() => {
                    const t = THEMES.find((th) => th.id === activeThemeId) ?? THEMES[0];
                    const v = t.cssVariables[mode];
                    return (
                        <>
                            <div className="flex items-center gap-0.5 shrink-0">
                                <div className="w-3 h-3 rounded-full border border-[#333]" style={{ backgroundColor: v['--primary'] }} />
                                <div className="w-3 h-3 rounded-full border border-[#333]" style={{ backgroundColor: v['--accent'] }} />
                                <div className="w-3 h-3 rounded-full border border-[#333]" style={{ backgroundColor: v['--secondary'] }} />
                            </div>
                            <span className="text-[11px] text-[#888] flex-1 truncate">{t.name} colors</span>
                        </>
                    );
                })()}
                <svg className={`w-3 h-3 text-[#444] transition-transform shrink-0 ${open ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
                </svg>
            </button>
            {open && (
                <div className="absolute z-50 mt-1 left-0 right-0 max-h-[280px] overflow-y-auto bg-[#141414] border border-[#252525] rounded-lg shadow-xl py-1">
                    {THEMES.map((t) => {
                        const v = t.cssVariables[mode];
                        const isCurrent = t.id === activeThemeId;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => { onApplyColors(t.id); setOpen(false); }}
                                className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-left transition-colors ${
                                    isCurrent ? 'bg-[#1e1e1e] text-white' : 'text-[#999] hover:bg-[#1a1a1a] hover:text-white'
                                }`}
                            >
                                <span className="text-[11px] font-medium flex-1 truncate">{t.name}</span>
                                <div className="flex items-center gap-0.5 shrink-0">
                                    <div className="w-3 h-3 rounded-full border border-[#333]" style={{ backgroundColor: v['--primary'] }} />
                                    <div className="w-3 h-3 rounded-full border border-[#333]" style={{ backgroundColor: v['--accent'] }} />
                                    <div className="w-3 h-3 rounded-full border border-[#333]" style={{ backgroundColor: v['--secondary'] }} />
                                </div>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

/* ═══════════════════════════════════════════════════════════════════════════════
   THEME DROPDOWN — custom dropdown with color swatches for the sidebar
   ═══════════════════════════════════════════════════════════════════════════════ */
function ThemeDropdown({ activeThemeId, onSelect }: { activeThemeId: string; onSelect: (id: string) => void }) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const active = THEMES.find((t) => t.id === activeThemeId) ?? THEMES[0];

    useEffect(() => {
        if (!open) return;
        const onClickOut = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener('mousedown', onClickOut);
        return () => document.removeEventListener('mousedown', onClickOut);
    }, [open]);

    return (
        <div className="px-4 py-3 border-b border-[#1a1a1a]" ref={ref}>
            <div className="text-[9px] font-semibold text-[#444] uppercase tracking-widest mb-2">Preset</div>
            <button
                type="button"
                onClick={() => setOpen(!open)}
                className="w-full flex items-center gap-2 bg-[#141414] border border-[#252525] rounded-lg px-3 py-2 text-left hover:border-[#333] transition-colors"
            >
                <div className="flex items-center gap-1 shrink-0">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: active.cssVariables.dark['--primary'] }} />
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: active.cssVariables.dark['--accent'] }} />
                </div>
                <span className="text-white text-[12px] font-medium flex-1 truncate">{active.name}</span>
                <svg className={`w-3 h-3 text-[#444] transition-transform ${open ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
                </svg>
            </button>
            {open && (
                <div className="absolute z-50 mt-1 w-[238px] max-h-[320px] overflow-y-auto bg-[#141414] border border-[#252525] rounded-lg shadow-xl py-1">
                    {THEMES.map((t) => {
                        const isSelected = t.id === activeThemeId;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => { onSelect(t.id); setOpen(false); }}
                                className={`w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors ${
                                    isSelected ? 'bg-[#1e1e1e] text-white' : 'text-[#999] hover:bg-[#1a1a1a] hover:text-white'
                                }`}
                            >
                                <span className="text-[12px] font-medium flex-1 truncate">{t.name}</span>
                                <div className="flex items-center gap-0.5 shrink-0">
                                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: t.cssVariables.dark['--primary'] }} />
                                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: t.cssVariables.dark['--accent'] }} />
                                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: t.cssVariables.dark['--secondary'] }} />
                                </div>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

/* ═══════════════════════════════════════════════════════════════════════════════
   PICKER CARD — individual card in the theme grid with light/dark toggle
   ═══════════════════════════════════════════════════════════════════════════════ */
function PickerCard({ theme, isActive, onPick }: { theme: ThemePreset; isActive: boolean; onPick: () => void }) {
    const [previewMode, setPreviewMode] = useState<'light' | 'dark'>('dark');

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onPick}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(); } }}
            className={`group relative rounded-xl border text-left transition-all duration-200 overflow-hidden cursor-pointer ${
                isActive
                    ? 'border-[#296AED]/60 bg-[#296AED]/[0.06]'
                    : 'border-[#1a1a1a] bg-[#0f0f0f] hover:border-[#252525] hover:bg-[#111]'
            }`}
        >
            {isActive && <div className="absolute inset-0 rounded-xl ring-1 ring-[#296AED]/30 pointer-events-none z-10" />}
            <div className="m-2 mb-0 rounded-t-[6px] overflow-hidden border border-b-0 border-[#1a1a1a] group-hover:border-[#222] transition-colors">
                <div className="flex items-center gap-[3px] px-[6px] py-[3px] bg-[#0c0c0c]" style={{ borderBottom: '0.5px solid #1a1a1a' }}>
                    <div className="w-[4px] h-[4px] rounded-full bg-[#ff5f57]/60" />
                    <div className="w-[4px] h-[4px] rounded-full bg-[#febc2e]/60" />
                    <div className="w-[4px] h-[4px] rounded-full bg-[#28c840]/60" />
                    <div className="ml-[6px] flex-1 h-[6px] rounded-[3px] bg-[#141414]" />
                </div>
                <MiniSiteMockup theme={theme} mode={previewMode} />
            </div>
            <div className="px-3 pt-2 pb-2.5 flex items-end justify-between gap-2">
                <div className="min-w-0">
                    <div className={`text-[12px] font-semibold truncate leading-tight ${isActive ? 'text-white' : 'text-[#888] group-hover:text-[#bbb]'} transition-colors`}>
                        {theme.name}
                    </div>
                    <div className="text-[10px] text-[#333] truncate mt-0.5 leading-tight">{theme.fonts[0]}</div>
                </div>
                {/* Light/Dark toggle */}
                <div
                    className="flex items-center shrink-0 rounded-full bg-[#0a0a0a] border border-[#1a1a1a] p-[1px]"
                    onClick={(e) => e.stopPropagation()}
                >
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setPreviewMode('light'); }}
                        className={`p-[3px] rounded-full transition-all duration-150 ${
                            previewMode === 'light' ? 'bg-[#1e1e1e] text-amber-400/90' : 'text-[#333] hover:text-[#555]'
                        }`}
                        aria-label="Light mode preview"
                    >
                        <svg className="w-[10px] h-[10px]" viewBox="0 0 20 20" fill="currentColor">
                            <path d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z" />
                        </svg>
                    </button>
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setPreviewMode('dark'); }}
                        className={`p-[3px] rounded-full transition-all duration-150 ${
                            previewMode === 'dark' ? 'bg-[#1e1e1e] text-blue-400/80' : 'text-[#333] hover:text-[#555]'
                        }`}
                        aria-label="Dark mode preview"
                    >
                        <svg className="w-[10px] h-[10px]" viewBox="0 0 20 20" fill="currentColor">
                            <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" />
                        </svg>
                    </button>
                </div>
            </div>
        </div>
    );
}

/* ═══════════════════════════════════════════════════════════════════════════════
   MAIN MODAL
   ═══════════════════════════════════════════════════════════════════════════════ */
export default function ThemeStylesModal({
    isOpen,
    selectedThemeId,
    initialOverrides,
    onSelect,
    onClose,
}: ThemeStylesModalProps) {
    const [activeThemeId, setActiveThemeId] = useState(selectedThemeId || THEMES[0].id);
    const [mode, setMode] = useState<Mode>('dark');
    const [viewMode, setViewMode] = useState<ViewMode>('dashboard');
    const [scopedOverrides, setScopedOverrides] = useState<ScopedOverrides>({ ...EMPTY_SCOPED });
    const [radiusOverride, setRadiusOverride] = useState<string | null>(null);
    const [fontOverride, setFontOverride] = useState<string | null>(null);
    const [fontWeightOverride, setFontWeightOverride] = useState<string | null>(null);
    const [sidebarTab, setSidebarTab] = useState<'colors' | 'typography' | 'effects'>('colors');
    const [step, setStep] = useState<'pick' | 'customize'>(selectedThemeId ? 'customize' : 'pick');

    const theme = THEMES.find((t) => t.id === activeThemeId) ?? THEMES[0];

    // Current mode's overrides (convenience)
    const overrides = scopedOverrides[mode];

    useEffect(() => {
        if (isOpen) {
            const id = selectedThemeId || THEMES[0].id;
            const t = THEMES.find((th) => th.id === id) ?? THEMES[0];
            setActiveThemeId(id);
            setMode('dark');
            setViewMode('dashboard');
            setSidebarTab('colors');
            setStep(selectedThemeId ? 'customize' : 'pick');

            // Restore previous overrides if they exist
            if (initialOverrides && Object.keys(initialOverrides).length > 0) {
                const lightOverrides: ThemeOverrides = {};
                const darkOverrides: ThemeOverrides = {};
                let restoredRadius: string | null = null;
                let restoredFont: string | null = null;
                let restoredFontWeight: string | null = null;
                for (const [k, v] of Object.entries(initialOverrides)) {
                    if (k === '--radius') {
                        restoredRadius = v;
                    } else if (k === '--font-sans') {
                        const match = v.match(/^'([^']+)'/);
                        if (match) restoredFont = match[1];
                    } else if (k === '--font-heading') {
                        // Skip — we derive heading from sans
                    } else if (k === '--font-weight-base') {
                        restoredFontWeight = v;
                    } else if (k === '--font-weight-heading') {
                        // Skip — derived from base
                    } else if (k.startsWith('light__')) {
                        lightOverrides[k.replace('light__', '')] = v;
                    } else if (k.startsWith('dark__')) {
                        darkOverrides[k.replace('dark__', '')] = v;
                    } else {
                        // Legacy flat format — apply to both modes
                        lightOverrides[k] = v;
                        darkOverrides[k] = v;
                    }
                }
                setScopedOverrides({ light: lightOverrides, dark: darkOverrides });
                setRadiusOverride(restoredRadius);
                setFontOverride(restoredFont);
                setFontWeightOverride(restoredFontWeight);
                if (restoredFont) loadGoogleFont(restoredFont);
            } else {
                setScopedOverrides({ light: {}, dark: {} });
                setRadiusOverride(null);
                setFontOverride(null);
                setFontWeightOverride(null);
            }

            loadGoogleFont(t.fonts[0]);
            preloadAllFonts();
        }
    }, [isOpen, selectedThemeId, initialOverrides]);

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = 'unset';
        };
    }, [isOpen, onClose]);

    // Load Google Font dynamically when font changes
    useEffect(() => {
        loadGoogleFont(fontOverride ?? theme.fonts[0]);
    }, [fontOverride, theme.fonts]);

    const handlePresetChange = useCallback((id: string) => {
        const t = THEMES.find((th) => th.id === id) ?? THEMES[0];
        loadGoogleFont(t.fonts[0]);
        setActiveThemeId(id);
        setScopedOverrides({ light: {}, dark: {} });
        setRadiusOverride(null);
        setFontOverride(null);
        setFontWeightOverride(null);
    }, []);

    const handlePickTheme = useCallback((id: string) => {
        handlePresetChange(id);
        setStep('customize');
    }, [handlePresetChange]);

    const handleColorChange = useCallback((key: string, value: string) => {
        setScopedOverrides((prev) => ({
            ...prev,
            [mode]: { ...prev[mode], [key]: value },
        }));
    }, [mode]);

    const handleApply = useCallback(() => {
        const allOverrides: Record<string, string> = {};
        // Prefix overrides with their mode so backend can scope them
        for (const [k, v] of Object.entries(scopedOverrides.light)) {
            allOverrides[`light__${k}`] = v;
        }
        for (const [k, v] of Object.entries(scopedOverrides.dark)) {
            allOverrides[`dark__${k}`] = v;
        }
        if (radiusOverride) allOverrides['--radius'] = radiusOverride;
        if (fontOverride) {
            allOverrides['--font-sans'] = `'${fontOverride}', sans-serif`;
            allOverrides['--font-heading'] = `'${fontOverride}', sans-serif`;
        }
        if (fontWeightOverride) {
            allOverrides['--font-weight-base'] = fontWeightOverride;
            // Headings get one step bolder (capped at 700)
            const headingWeight = String(Math.min(Number(fontWeightOverride) + 200, 700));
            allOverrides['--font-weight-heading'] = headingWeight;
        }
        const hasOverrides = Object.keys(allOverrides).length > 0;
        onSelect(activeThemeId, hasOverrides ? allOverrides : undefined);
        onClose();
    }, [activeThemeId, scopedOverrides, radiusOverride, fontOverride, fontWeightOverride, onSelect, onClose]);

    if (!isOpen) return null;

    const c = getVars(theme, mode, overrides);
    const r = radiusOverride ?? theme.radius;
    const font = fontOverride ?? theme.fonts[0];
    const fontWeight = fontWeightOverride ?? '400';

    // Current color values for the editor (merge base + overrides)
    const currentColors: Record<string, string> = {};
    for (const { key } of COLOR_KEYS) {
        currentColors[key] = overrides[key] ?? theme.cssVariables[mode][key];
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={onClose}>
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
            <div
                className="relative w-full max-w-[1280px] mx-4 bg-[#0a0a0a] rounded-xl overflow-hidden border border-[#1e1e1e] flex flex-col"
                style={{ maxHeight: 'calc(100vh - 40px)', height: '88vh' }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* ── Header ──────────────────────────────────────────────────── */}
                <div className="flex items-center justify-between px-5 py-3 border-b border-[#1a1a1a] flex-shrink-0">
                    <div className="flex items-center gap-3">
                        {step === 'customize' && (
                            <button
                                onClick={() => setStep('pick')}
                                className="flex items-center gap-1 text-[11px] text-[#444] hover:text-white transition-colors mr-1"
                            >
                                <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M12.79 5.23a.75.75 0 01-.02 1.06L8.832 10l3.938 3.71a.75.75 0 11-1.04 1.08l-4.5-4.25a.75.75 0 010-1.08l4.5-4.25a.75.75 0 011.06.02z" clipRule="evenodd" />
                                </svg>
                                Themes
                            </button>
                        )}
                        <h2 className="text-white text-[14px] font-semibold">
                            {step === 'pick' ? 'Choose Theme' : 'Styles Builder'}
                        </h2>
                        <div className="h-3.5 w-px bg-[#222]" />
                        <span className="text-[10px] text-[#444]">
                            {step === 'pick' ? 'Select a preset to preview and customize' : 'Preview your app\u2019s look and feel'}
                        </span>
                    </div>
                    <button onClick={onClose} className="text-[#444] hover:text-white transition-colors p-1 rounded-md hover:bg-[#1a1a1a]">
                        <XMarkIcon className="w-4 h-4" />
                    </button>
                </div>

                {/* ── Body ─────────────────────────────────────────────────────── */}
                {step === 'pick' ? (
                    /* ── Theme Picker Grid ─────────────────────────────────────── */
                    <div className="flex-1 overflow-y-auto p-6">
                        <div className="max-w-[900px] mx-auto">
                            <p className="text-[12px] text-[#444] mb-5">Choose a theme to preview and customize, or let the AI decide.</p>
                            <div className="grid grid-cols-4 gap-3">
                                {THEMES.map((t) => (
                                    <PickerCard
                                        key={t.id}
                                        theme={t}
                                        isActive={activeThemeId === t.id}
                                        onPick={() => handlePickTheme(t.id)}
                                    />
                                ))}

                                {/* AI Decides card */}
                                <button
                                    type="button"
                                    onClick={() => { onSelect('', undefined); onClose(); }}
                                    className="group relative rounded-xl border text-left transition-all duration-200 overflow-hidden cursor-pointer border-[#1a1a1a] bg-[#0f0f0f] hover:border-[#252525] hover:bg-[#111]"
                                >
                                    <div className="m-2 mb-0 rounded-t-[6px] overflow-hidden border border-b-0 border-[#1a1a1a] group-hover:border-[#222] transition-colors">
                                        <div className="flex items-center gap-[3px] px-[6px] py-[3px] bg-[#0c0c0c]" style={{ borderBottom: '0.5px solid #1a1a1a' }}>
                                            <div className="w-[4px] h-[4px] rounded-full bg-[#333]" />
                                            <div className="w-[4px] h-[4px] rounded-full bg-[#333]" />
                                            <div className="w-[4px] h-[4px] rounded-full bg-[#333]" />
                                            <div className="ml-[6px] flex-1 h-[6px] rounded-[3px] bg-[#141414]" />
                                        </div>
                                        <div className="w-full aspect-[4/3] bg-[#080808] flex flex-col items-center justify-center gap-1.5">
                                            <svg className="w-5 h-5 text-[#2a2a2a] group-hover:text-[#444] transition-colors" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2">
                                                <path d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" strokeLinecap="round" strokeLinejoin="round" />
                                            </svg>
                                            <span className="text-[8px] text-[#2a2a2a] group-hover:text-[#444] transition-colors font-medium tracking-wide">AI DECIDES</span>
                                        </div>
                                    </div>
                                    <div className="px-3 pt-2 pb-2.5">
                                        <div className="text-[12px] font-semibold leading-tight text-[#888] group-hover:text-[#bbb] transition-colors">No Theme</div>
                                        <div className="text-[10px] text-[#333] mt-0.5 leading-tight">AI generates design</div>
                                    </div>
                                </button>
                            </div>
                        </div>
                    </div>
                ) : (
                <div className="flex flex-1 min-h-0">

                    {/* ── Preview ───────────────────────────────────────────────── */}
                    <div className="flex-1 flex flex-col min-w-0 border-r border-[#1a1a1a]">
                        <div className="px-4 py-2 border-b border-[#1a1a1a] flex-shrink-0 flex items-center justify-between">
                            {/* View mode toggle */}
                            <div className="flex bg-[#111] rounded-lg border border-[#1a1a1a] p-0.5">
                                {(['dashboard', 'landing'] as const).map((vm) => (
                                    <button
                                        key={vm}
                                        onClick={() => setViewMode(vm)}
                                        className={`px-3 py-1 text-[9px] font-semibold rounded-md transition-all capitalize ${viewMode === vm ? 'bg-[#1e1e1e] text-white' : 'text-[#444] hover:text-[#666]'}`}
                                    >
                                        {vm === 'dashboard' ? 'Dashboard' : 'Landing Page'}
                                    </button>
                                ))}
                            </div>
                            <span className="text-[9px] text-[#333] font-mono">{theme.name} / {mode}</span>
                        </div>
                        <div
                            className="flex-1 overflow-y-auto p-4 transition-colors duration-200 theme-preview-area"
                            style={{
                                backgroundColor: c.bg,
                                fontFamily: `'${font}', sans-serif`,
                                fontWeight: Number(fontWeight),
                                '--tp-pri': c.pri,
                                '--tp-priFg': c.priFg,
                                '--tp-sec': c.sec,
                                '--tp-fg': c.fg,
                                '--tp-bg': c.bg,
                                '--tp-card': c.card,
                                '--tp-border': c.border,
                                '--tp-muted': c.muted,
                                '--tp-mutedFg': c.mutedFg,
                                '--tp-accent': c.accent,
                                '--tp-destructive': c.destructive,
                            } as React.CSSProperties}
                        >
                            {/* Scoped hover styles for interactive specimens */}
                            <style>{`
                                .theme-preview-area .sp-btn {
                                    cursor: pointer;
                                    transition: all 0.15s ease;
                                    user-select: none;
                                }
                                .theme-preview-area .sp-btn:hover {
                                    opacity: 0.85;
                                    transform: translateY(-1px);
                                }
                                .theme-preview-area .sp-btn:active {
                                    transform: translateY(0);
                                    opacity: 0.7;
                                }
                                .theme-preview-area .sp-btn-outline:hover {
                                    background-color: var(--tp-muted) !important;
                                }
                                .theme-preview-area .sp-btn-ghost:hover {
                                    background-color: var(--tp-muted) !important;
                                    border-radius: 4px;
                                }
                                .theme-preview-area .sp-link {
                                    cursor: pointer;
                                    transition: color 0.15s ease;
                                }
                                .theme-preview-area .sp-link:hover {
                                    color: var(--tp-pri) !important;
                                }
                                .theme-preview-area .sp-card-hover {
                                    transition: all 0.2s ease;
                                    cursor: pointer;
                                }
                                .theme-preview-area .sp-card-hover:hover {
                                    border-color: var(--tp-pri) !important;
                                    box-shadow: 0 4px 12px rgba(0,0,0,0.1);
                                    transform: translateY(-1px);
                                }
                                .theme-preview-area .sp-row-hover {
                                    transition: background-color 0.15s ease;
                                }
                                .theme-preview-area .sp-row-hover:hover {
                                    background-color: var(--tp-muted) !important;
                                }
                                .theme-preview-area .sp-tab {
                                    cursor: pointer;
                                    transition: all 0.15s ease;
                                }
                                .theme-preview-area .sp-tab:hover {
                                    color: var(--tp-fg) !important;
                                }
                                .theme-preview-area .sp-input-focus:focus-within {
                                    border-color: var(--tp-pri) !important;
                                    box-shadow: 0 0 0 2px color-mix(in srgb, var(--tp-pri) 20%, transparent);
                                }
                                .theme-preview-area .sp-bar {
                                    transition: opacity 0.15s ease;
                                }
                                .theme-preview-area .sp-bar:hover {
                                    opacity: 1 !important;
                                }
                                .theme-preview-area .sp-toggle {
                                    cursor: pointer;
                                    transition: opacity 0.15s ease;
                                }
                                .theme-preview-area .sp-toggle:hover {
                                    opacity: 0.8;
                                }
                            `}</style>
                            {viewMode === 'dashboard' ? (
                                <div className="flex gap-3 max-w-[960px] mx-auto" style={{ minHeight: '600px' }}>
                                    {/* App sidebar */}
                                    <div className="w-[170px] flex-shrink-0" style={{ borderRadius: r, overflow: 'hidden', border: `1px solid ${c.border}` }}>
                                        <SidebarSpecimen c={c} r={r} />
                                    </div>
                                    {/* Main content grid */}
                                    <div className="flex-1 grid grid-cols-2 gap-3 content-start">
                                        <div className="col-span-2">
                                            <NavSpecimen c={c} r={r} />
                                        </div>
                                        <TableSpecimen c={c} r={r} />
                                        <ChartSpecimen c={c} r={r} />
                                        <TabsSpecimen c={c} r={r} />
                                        <AlertsSpecimen c={c} r={r} />
                                        <InputsSpecimen c={c} r={r} />
                                        <CardSpecimen c={c} r={r} />
                                        <ButtonsSpecimen c={c} r={r} />
                                        <ToggleBadgeSpecimen c={c} r={r} />
                                        <div className="col-span-2">
                                            <AuthFormSpecimen c={c} r={r} />
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="max-w-[900px] mx-auto space-y-3">
                                    {/* Full-width hero */}
                                    <HeroSpecimen c={c} r={r} />
                                    {/* Full-width stats */}
                                    <StatsSpecimen c={c} r={r} />
                                    {/* 2-col: features + pricing */}
                                    <div className="grid grid-cols-2 gap-3">
                                        <FeatureGridSpecimen c={c} r={r} />
                                        <PricingSpecimen c={c} r={r} />
                                    </div>
                                    {/* Full-width testimonials */}
                                    <TestimonialSpecimen c={c} r={r} />
                                    {/* Full-width FAQ */}
                                    <FAQSpecimen c={c} r={r} />
                                    {/* Full-width CTA */}
                                    <CTASpecimen c={c} r={r} />
                                    {/* Full-width newsletter */}
                                    <NewsletterSpecimen c={c} r={r} />
                                    {/* Full-width footer */}
                                    <FooterSpecimen c={c} r={r} />
                                </div>
                            )}
                        </div>
                    </div>

                    {/* ── Sidebar ───────────────────────────────────────────────── */}
                    <div className="w-[270px] flex-shrink-0 flex flex-col bg-[#0a0a0a]">

                        {/* Preset — custom dropdown with color swatches */}
                        <ThemeDropdown
                            activeThemeId={activeThemeId}
                            onSelect={handlePresetChange}
                        />

                        {/* Theme toggle */}
                        <div className="px-4 py-3 border-b border-[#1a1a1a]">
                            <div className="text-[9px] font-semibold text-[#444] uppercase tracking-widest mb-2">Theme</div>
                            <div className="flex bg-[#111] rounded-lg border border-[#1a1a1a] p-0.5">
                                {(['light', 'dark'] as const).map((m) => (
                                    <button
                                        key={m}
                                        onClick={() => setMode(m)}
                                        className={`flex-1 py-1.5 text-[10px] font-semibold rounded-md transition-all capitalize ${mode === m ? 'bg-[#1e1e1e] text-white' : 'text-[#444] hover:text-[#666]'}`}
                                    >
                                        {m}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Tabs: Colors / Typography / Effects */}
                        <div className="flex border-b border-[#1a1a1a]">
                            {(['colors', 'typography', 'effects'] as const).map((tab) => (
                                <button
                                    key={tab}
                                    onClick={() => setSidebarTab(tab)}
                                    className={`flex-1 py-2 text-[9px] font-semibold uppercase tracking-wider transition-colors ${sidebarTab === tab ? 'text-white border-b-2 border-white' : 'text-[#444] hover:text-[#666]'}`}
                                >
                                    {tab}
                                </button>
                            ))}
                        </div>

                        {/* Tab content — scrollable */}
                        <div className="flex-1 overflow-y-auto">
                            {sidebarTab === 'colors' && (
                                <div className="px-4 py-3 space-y-0.5">
                                    {/* Color palette quick-switcher */}
                                    <ColorPaletteDropdown
                                        activeThemeId={activeThemeId}
                                        mode={mode}
                                        onApplyColors={(sourceThemeId) => {
                                            const source = THEMES.find((t) => t.id === sourceThemeId);
                                            if (!source) return;
                                            const colorOverrides: ThemeOverrides = {};
                                            for (const { key } of COLOR_KEYS) {
                                                colorOverrides[key] = source.cssVariables[mode][key];
                                            }
                                            setScopedOverrides((prev) => ({
                                                ...prev,
                                                [mode]: { ...prev[mode], ...colorOverrides },
                                            }));
                                        }}
                                    />
                                    {COLOR_KEYS.map(({ key, label }) => (
                                        <ThemeColorRow
                                            key={key}
                                            label={label}
                                            value={currentColors[key]}
                                            onChange={(v) => handleColorChange(key, v)}
                                        />
                                    ))}
                                </div>
                            )}
                            {sidebarTab === 'typography' && (
                                <div className="px-4 py-3">
                                    <div className="text-[9px] font-semibold text-[#444] uppercase tracking-widest mb-2">Font Family</div>
                                    <div className="mb-1">
                                        <FontDropdown
                                            value={font}
                                            onChange={(f) => { loadGoogleFont(f); setFontOverride(f); }}
                                        />
                                    </div>
                                    {/* Font preview */}
                                    <div className="px-3 py-2 rounded-lg mb-4" style={{ backgroundColor: '#141414', border: '1px solid #1e1e1e' }}>
                                        <div className="text-[15px] font-semibold text-white mb-0.5" style={{ fontFamily: `'${font}', sans-serif` }}>
                                            The quick brown fox
                                        </div>
                                        <div className="text-[11px] text-[#666]" style={{ fontFamily: `'${font}', sans-serif` }}>
                                            Aa Bb Cc Dd Ee 0123456789
                                        </div>
                                    </div>

                                    {/* Font Weight */}
                                    <div className="text-[9px] font-semibold text-[#444] uppercase tracking-widest mb-2">Font Weight</div>
                                    <div className="flex gap-1 mb-4">
                                        {FONT_WEIGHT_OPTIONS.map((w) => (
                                            <button
                                                key={w.value}
                                                onClick={() => setFontWeightOverride(w.value)}
                                                className={`flex-1 py-1.5 text-[9px] rounded-md border transition-all ${
                                                    fontWeight === w.value
                                                        ? 'bg-white text-black border-white font-semibold'
                                                        : 'bg-transparent text-[#555] border-[#1e1e1e] hover:border-[#333] hover:text-[#888]'
                                                }`}
                                            >
                                                {w.label}
                                            </button>
                                        ))}
                                    </div>

                                    {/* Text Colors */}
                                    <div className="text-[9px] font-semibold text-[#444] uppercase tracking-widest mb-2">Text Colors</div>
                                    <div className="space-y-0.5 mb-4">
                                        <ThemeColorRow
                                            label="Foreground"
                                            value={currentColors['--foreground']}
                                            onChange={(v) => handleColorChange('--foreground', v)}
                                        />
                                        <ThemeColorRow
                                            label="Muted Text"
                                            value={overrides['--muted-foreground'] ?? theme.cssVariables[mode]['--muted-foreground']}
                                            onChange={(v) => handleColorChange('--muted-foreground', v)}
                                        />
                                        <ThemeColorRow
                                            label="Card Text"
                                            value={overrides['--card-foreground'] ?? theme.cssVariables[mode]['--card-foreground']}
                                            onChange={(v) => handleColorChange('--card-foreground', v)}
                                        />
                                    </div>

                                    <div className="text-[9px] font-semibold text-[#444] uppercase tracking-widest mb-2">Style</div>
                                    <div className="text-[12px] text-white font-medium mb-4">{theme.style}</div>
                                    <div className="text-[9px] font-semibold text-[#444] uppercase tracking-widest mb-2">Spacing</div>
                                    <div className="text-[12px] text-white font-medium">{theme.spacing}</div>
                                </div>
                            )}
                            {sidebarTab === 'effects' && (
                                <div className="px-4 py-3">
                                    <div className="text-[9px] font-semibold text-[#444] uppercase tracking-widest mb-2">Border Radius</div>
                                    <input
                                        type="range"
                                        min={0}
                                        max={RADIUS_STOPS.length - 1}
                                        value={RADIUS_STOPS.findIndex((s) => s.value === r)}
                                        onChange={(e) => setRadiusOverride(RADIUS_STOPS[Number(e.target.value)].value)}
                                        className="w-full accent-white mb-1"
                                    />
                                    <div className="flex items-center justify-between mb-4">
                                        <span className="text-[10px] text-[#555]">0px</span>
                                        <span className="text-[11px] text-white font-mono">{r}</span>
                                        <span className="text-[10px] text-[#555]">1.5rem</span>
                                    </div>
                                    <div className="text-[9px] font-semibold text-[#444] uppercase tracking-widest mb-2">Preview</div>
                                    <div className="flex gap-2">
                                        <div className="w-12 h-12" style={{ backgroundColor: c.pri, borderRadius: r, border: `1px solid ${c.border}` }} />
                                        <div className="w-12 h-12" style={{ backgroundColor: c.sec, borderRadius: r, border: `1px solid ${c.border}` }} />
                                        <div className="w-12 h-12" style={{ backgroundColor: c.card, borderRadius: r, border: `1px solid ${c.border}` }} />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Footer actions */}
                        <div className="px-4 py-3 border-t border-[#1a1a1a] flex-shrink-0 space-y-2">
                            <button
                                onClick={() => { setScopedOverrides({ light: {}, dark: {} }); setRadiusOverride(null); setFontOverride(null); setFontWeightOverride(null); }}
                                className="w-full py-1.5 rounded-lg text-[11px] font-medium text-[#555] hover:text-white border border-[#1e1e1e] hover:border-[#333] transition-all"
                            >
                                Reset
                            </button>
                            <button
                                onClick={handleApply}
                                className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-[12px] font-semibold transition-all hover:opacity-90"
                                style={{ backgroundColor: c.pri, color: c.priFg }}
                            >
                                <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor"><path d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z" /></svg>
                                Apply Styles
                            </button>
                        </div>
                    </div>
                </div>
                )}
            </div>
        </div>
    );
}
