'use client';

import {
    useState,
    useEffect,
    useRef,
    useCallback,
    type DragEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { observer } from 'mobx-react-lite';
import { useProjectStore } from '@/stores';
import type { CustomFont } from '@/stores/ProjectStore';
import ColorPicker from '@/components/editor/RightPanel/ColorPicker';
import {
    FONT_OPTIONS,
    FONTS_PRELOAD_URL,
    CATEGORY_LABELS,
    CATEGORY_ORDER,
    buildGoogleFontImportUrl,
    extractFontFamily,
    findFontOption,
    type FontOption,
} from '@/data/fonts';
import {
    PlusIcon,
    TrashIcon,
    ArrowUpTrayIcon,
    ChevronRightIcon,
    XMarkIcon,
    MagnifyingGlassIcon,
    SunIcon,
    MoonIcon,
} from '@heroicons/react/24/outline';
import { toast } from 'sonner';

// ─── Constants ────────────────────────────────────────────────────────────────

const STANDARD_VARS = new Set([
    '--background', '--foreground',
    '--card', '--card-foreground',
    '--popover', '--popover-foreground',
    '--primary', '--primary-foreground',
    '--secondary', '--secondary-foreground',
    '--muted', '--muted-foreground',
    '--accent', '--accent-foreground',
    '--destructive', '--destructive-foreground',
    '--border', '--input', '--ring',
    '--radius', '--shadow',
    '--font-sans', '--font-mono', '--font-heading', '--font-body',
    '--color-primary', '--color-background', '--color-foreground',
    '--color-secondary', '--color-accent', '--color-destructive',
    '--color-muted', '--color-border', '--color-ring', '--color-input',
]);

const FONT_VARS: Array<{ label: string; variable: string; target: 'sans' | 'mono' }> = [
    { label: 'Body Text', variable: '--font-sans', target: 'sans' },
    { label: 'Headings', variable: '--font-heading', target: 'sans' },
    { label: 'Code', variable: '--font-mono', target: 'mono' },
];

// Only show the 6 most important colors in Essentials
const ESSENTIAL_COLOR_VARS = [
    '--background', '--foreground',
    '--primary', '--primary-foreground',
    '--accent', '--accent-foreground',
];

const RADIUS_PRESETS = [
    { label: 'None', value: '0px' },
    { label: 'Sm', value: '0.25rem' },
    { label: 'Md', value: '0.5rem' },
    { label: 'Lg', value: '0.75rem' },
    { label: 'Full', value: '9999px' },
];

const RADIUS_SHAPE: Record<string, string> = {
    '0px': '0',
    '0.25rem': '2px',
    '0.5rem': '4px',
    '0.75rem': '5px',
    '9999px': '9999px',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isColorValue(v: string): boolean {
    const t = v.trim();
    return (
        /^#[0-9a-f]{3,8}$/i.test(t) ||
        /^oklch\(/i.test(t) || /^oklab\(/i.test(t) ||
        /^rgb\(/i.test(t) || /^rgba\(/i.test(t) ||
        /^hsl\(/i.test(t) || /^hsla\(/i.test(t)
    );
}

function labelFromVar(v: string) {
    return v.replace(/^--/, '').replace(/-/g, ' ')
        .replace(/\b\w/g, l => l.toUpperCase());
}

function displayHex(v: string): string {
    if (v.startsWith('#')) return v.slice(0, 7).toUpperCase();
    return v.length > 14 ? v.slice(0, 14) + '…' : v;
}

function isLightColor(v: string): boolean {
    if (/^#f[0-9a-f]{5}$/i.test(v) || /^#e[0-9a-f]{5}$/i.test(v) || v === '#fff' || v === '#ffffff') return true;
    if (/oklch\(0\.[89]/i.test(v) || /oklch\(1[^)]*\)/i.test(v)) return true;
    return false;
}

const CHECKER_BG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3Crect width='4' height='4' fill='%23333'/%3E%3Crect x='4' y='4' width='4' height='4' fill='%23333'/%3E%3Crect x='4' y='0' width='4' height='4' fill='%23222'/%3E%3Crect x='0' y='4' width='4' height='4' fill='%23222'/%3E%3C/svg%3E")`;

// ─── Section Label ────────────────────────────────────────────────────────────

function SectionLabel({ children, count, action }: {
    children: React.ReactNode;
    count?: number;
    action?: React.ReactNode;
}) {
    return (
        <div className="flex items-center gap-2.5 px-3 pt-6 pb-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em]"
                style={{ color: '#808080' }}>
                {children}
            </span>
            {count !== undefined && (
                <span className="text-[10px] tabular-nums px-1.5 py-px rounded"
                    style={{ color: '#666', background: 'rgba(255,255,255,0.04)' }}>
                    {count}
                </span>
            )}
            <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.06)' }} />
            {action}
        </div>
    );
}

// ─── Floating Color Picker ────────────────────────────────────────────────────

interface FloatingPickerProps {
    variable: string;
    value: string;
    anchorRect: DOMRect;
    sidebarWidth: number;
    onChange: (v: string) => void;
    onClose: () => void;
}

function FloatingPicker({ variable, value, anchorRect, sidebarWidth, onChange, onClose }: FloatingPickerProps) {
    const ref = useRef<HTMLDivElement>(null);

    const top = Math.max(8, Math.min(anchorRect.top - 16, window.innerHeight - 340));
    const left = sidebarWidth + 8;

    useEffect(() => {
        const id = setTimeout(() => {
            const handler = (e: MouseEvent) => {
                if (ref.current && !ref.current.contains(e.target as Node)) onClose();
            };
            document.addEventListener('mousedown', handler);
            return () => document.removeEventListener('mousedown', handler);
        }, 80);
        return () => clearTimeout(id);
    }, [onClose]);

    return createPortal(
        <div
            ref={ref}
            style={{ position: 'fixed', top, left, zIndex: 10000, width: 240 }}
            className="rounded-xl overflow-hidden shadow-[0_20px_40px_rgba(0,0,0,0.6),0_0_0_1px_rgba(255,255,255,0.08)] bg-[#1a1a1a]"
        >
            <ColorPicker value={value} onChange={onChange} onClose={onClose} solidOnly />
        </div>,
        document.body,
    );
}

// ─── Color Row ────────────────────────────────────────────────────────────────

interface ColorRowProps {
    variable: string;
    displayValue: string;
    isActive: boolean;
    isCustom: boolean;
    onActivate: (variable: string, value: string, rect: DOMRect) => void;
    onDelete?: (variable: string) => void;
}

function ColorRow({ variable, displayValue, isActive, isCustom, onActivate, onDelete }: ColorRowProps) {
    const btnRef = useRef<HTMLButtonElement>(null);

    return (
        <div className="relative group">
            {isActive && (
                <div className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full"
                    style={{ background: '#5b8cff', boxShadow: '0 0 8px rgba(91,140,255,0.25)' }} />
            )}
            <button
                ref={btnRef}
                className={`w-full flex items-center gap-3 px-3 py-[7px] transition-colors duration-150 ${!isActive ? 'hover:bg-white/[0.03]' : ''}`}
                style={{ background: isActive ? 'rgba(91,140,255,0.06)' : undefined }}
                onClick={() => { if (btnRef.current) onActivate(variable, displayValue, btnRef.current.getBoundingClientRect()); }}
            >
                <div className="flex-shrink-0 relative rounded-[5px] overflow-hidden"
                    style={{ width: 22, height: 22, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.1)' }}>
                    <div className="absolute inset-0" style={{ backgroundImage: CHECKER_BG, backgroundSize: '8px 8px' }} />
                    <div className="absolute inset-0" style={{ background: displayValue }} />
                </div>

                <span className="flex-1 text-left text-[12px] leading-none truncate font-medium"
                    style={{ color: isActive ? '#e0e0e0' : '#b0b0b0' }}>
                    {labelFromVar(variable)}
                </span>

                <span className={`text-[11px] font-mono flex-shrink-0 transition-opacity duration-150 ${isCustom && onDelete ? 'group-hover:opacity-0' : ''}`}
                    style={{ color: '#606060' }}>
                    {displayHex(displayValue)}
                </span>
            </button>

            {isCustom && onDelete && (
                <button
                    onClick={() => onDelete(variable)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-150 p-1 rounded hover:bg-red-500/10"
                    style={{ color: '#ef4444' }}
                >
                    <TrashIcon className="w-3.5 h-3.5" />
                </button>
            )}
        </div>
    );
}

// ─── Add Variable Inline Form ─────────────────────────────────────────────────

interface AddVarFormProps {
    onAdd: (name: string, value: string) => Promise<void>;
    onCancel: () => void;
}

function AddVarForm({ onAdd, onCancel }: AddVarFormProps) {
    const [name, setName] = useState('--');
    const [value, setValue] = useState('#6366f1');
    const [pickerRect, setPickerRect] = useState<DOMRect | null>(null);
    const [busy, setBusy] = useState(false);
    const swatchRef = useRef<HTMLButtonElement>(null);

    const submit = async () => {
        if (name === '--' || name.length < 3) return;
        setBusy(true);
        try { await onAdd(name, value); } finally { setBusy(false); }
    };

    return (
        <>
            <div className="mx-3 mb-1 rounded-lg overflow-hidden"
                style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <input
                    autoFocus
                    value={name}
                    onChange={e => {
                        let v = e.target.value;
                        if (!v.startsWith('--')) v = '--' + v.replace(/^-*/, '');
                        setName(v);
                    }}
                    onKeyDown={e => { if (e.key === 'Enter') submit(); if (e.key === 'Escape') onCancel(); }}
                    placeholder="--variable-name"
                    className="w-full px-3 py-2.5 text-[12px] font-mono bg-transparent focus:outline-none"
                    style={{ color: '#b0b0b0', borderBottom: '1px solid rgba(255,255,255,0.06)' }}
                />

                <button
                    ref={swatchRef}
                    onClick={() => { if (swatchRef.current) setPickerRect(swatchRef.current.getBoundingClientRect()); }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-white/[0.02] transition-colors"
                    style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}
                >
                    <div className="w-5 h-5 rounded-[4px] flex-shrink-0"
                        style={{ background: value, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.1)' }} />
                    <span className="text-[11px] font-mono flex-1 text-left" style={{ color: '#808080' }}>{value}</span>
                    <ChevronRightIcon className="w-3.5 h-3.5" style={{ color: '#555' }} />
                </button>

                <div className="flex">
                    <button onClick={onCancel}
                        className="flex-1 py-2.5 text-[11px] transition-colors hover:bg-white/[0.02]"
                        style={{ color: '#666', borderRight: '1px solid rgba(255,255,255,0.06)' }}>
                        Cancel
                    </button>
                    <button
                        onClick={submit}
                        disabled={busy || name === '--' || name.length < 3}
                        className="flex-1 py-2.5 text-[11px] font-medium transition-colors hover:bg-white/[0.02] disabled:cursor-not-allowed"
                        style={{ color: busy || name === '--' || name.length < 3 ? '#444' : '#5b8cff' }}
                    >
                        {busy ? 'Adding…' : 'Add Variable'}
                    </button>
                </div>
            </div>

            {pickerRect && (
                <FloatingPicker
                    variable={name}
                    value={value}
                    anchorRect={pickerRect}
                    sidebarWidth={pickerRect.right}
                    onChange={setValue}
                    onClose={() => setPickerRect(null)}
                />
            )}
        </>
    );
}

// ─── Radius Picker ────────────────────────────────────────────────────────────

function RadiusPicker({ value, onApply }: { value: string; onApply: (v: string, val: string) => void }) {
    const current = RADIUS_PRESETS.find(p => p.value === value);
    return (
        <div className="px-3 py-1">
            <div className="flex gap-1.5">
                {RADIUS_PRESETS.map(p => {
                    const isSelected = current?.value === p.value;
                    const shapeRadius = RADIUS_SHAPE[p.value] ?? '0';
                    return (
                        <button
                            key={p.value}
                            onClick={() => onApply('--radius', p.value)}
                            className="flex-1 flex flex-col items-center gap-1.5 py-2.5 rounded-md transition-all duration-150"
                            style={{
                                background: isSelected ? 'rgba(91,140,255,0.1)' : 'rgba(255,255,255,0.03)',
                                color: isSelected ? '#c0c0c0' : '#666',
                                border: `1px solid ${isSelected ? 'rgba(91,140,255,0.25)' : 'rgba(255,255,255,0.06)'}`,
                            }}
                        >
                            <div
                                style={{
                                    width: 16,
                                    height: 16,
                                    borderRadius: shapeRadius,
                                    border: `1.5px solid ${isSelected ? '#5b8cff' : '#555'}`,
                                    transition: 'all 150ms',
                                }}
                            />
                            <span className="text-[9px] font-medium">{p.label}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

// ─── Font Picker Dropdown ─────────────────────────────────────────────────────

interface FontPickerDropdownProps {
    variable: string;
    target: 'sans' | 'mono';
    currentFamily: string;
    anchorRect: DOMRect;
    sidebarWidth: number;
    customFonts: CustomFont[];
    onSelect: (font: FontOption) => Promise<void>;
    onSelectCustom: (font: CustomFont) => Promise<void>;
    onClose: () => void;
}

function FontPickerDropdown({ variable, target, currentFamily, anchorRect, sidebarWidth, customFonts, onSelect, onSelectCustom, onClose }: FontPickerDropdownProps) {
    const ref = useRef<HTMLDivElement>(null);
    const [search, setSearch] = useState('');
    const [applying, setApplying] = useState<string | null>(null);

    const dropdownHeight = 460;
    const top = Math.max(8, Math.round((window.innerHeight - dropdownHeight) / 2));
    const left = sidebarWidth + 8;

    useEffect(() => {
        const id = setTimeout(() => {
            const handler = (e: MouseEvent) => {
                if (ref.current && !ref.current.contains(e.target as Node)) onClose();
            };
            document.addEventListener('mousedown', handler);
            return () => document.removeEventListener('mousedown', handler);
        }, 80);
        return () => clearTimeout(id);
    }, [onClose]);

    const q = search.toLowerCase();
    const filtered = FONT_OPTIONS.filter(f => f.family.toLowerCase().includes(q));
    const filteredCustom = customFonts.filter(f => f.family.toLowerCase().includes(q));
    const grouped = CATEGORY_ORDER
        .map(cat => ({ cat, fonts: filtered.filter(f => f.category === cat) }))
        .filter(g => g.fonts.length > 0);

    const applyGoogle = async (font: FontOption) => {
        setApplying(font.family);
        try { await onSelect(font); }
        finally { setApplying(null); onClose(); }
    };

    const applyCustom = async (font: CustomFont) => {
        setApplying(font.family);
        try { await onSelectCustom(font); }
        finally { setApplying(null); onClose(); }
    };

    return createPortal(
        <div
            ref={ref}
            className="rounded-xl overflow-hidden shadow-[0_20px_40px_rgba(0,0,0,0.6),0_0_0_1px_rgba(255,255,255,0.08)]"
            style={{ position: 'fixed', top, left, zIndex: 10000, width: 260, maxHeight: dropdownHeight, background: '#1a1a1a' }}
        >
            {/* Search */}
            <div className="px-2.5 py-2.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg"
                    style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}>
                    <MagnifyingGlassIcon className="w-3.5 h-3.5 flex-shrink-0" style={{ color: '#555' }} />
                    <input
                        autoFocus
                        placeholder="Search fonts…"
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        className="flex-1 bg-transparent text-[12px] focus:outline-none"
                        style={{ color: '#b0b0b0' }}
                    />
                    {search && (
                        <button onClick={() => setSearch('')} className="hover:text-[#999] transition-colors" style={{ color: '#555' }}>
                            <XMarkIcon className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            </div>

            {/* Font list */}
            <div className="scrollbar-thin" style={{ maxHeight: dropdownHeight - 54, overflowY: 'auto' }}>
                {/* Custom uploaded fonts */}
                {filteredCustom.length > 0 && (
                    <div>
                        {!search && (
                            <div className="px-3 pt-3 pb-1.5 flex items-center gap-2">
                                <span className="text-[10px] font-semibold uppercase tracking-[0.12em]" style={{ color: '#5b8cff' }}>
                                    Your Fonts
                                </span>
                                <div className="flex-1 h-px" style={{ background: 'rgba(91,140,255,0.15)' }} />
                            </div>
                        )}
                        {filteredCustom.map(font => {
                            const isApplied = font.family.toLowerCase() === currentFamily.toLowerCase();
                            const isApplying = applying === font.family;
                            return (
                                <button
                                    key={font.filename}
                                    onClick={() => applyCustom(font)}
                                    disabled={!!applying}
                                    className={`w-full flex items-center gap-2.5 px-3 py-[8px] transition-colors duration-150 disabled:opacity-50 ${!isApplied ? 'hover:bg-white/[0.04]' : ''}`}
                                    style={{ background: isApplied ? 'rgba(91,140,255,0.08)' : undefined }}
                                >
                                    <span
                                        className="flex-1 text-left truncate text-[13px]"
                                        style={{
                                            fontFamily: `'${font.family}', sans-serif`,
                                            color: isApplied ? '#e0e0e0' : '#a0a0a0',
                                        }}
                                    >
                                        {font.family}
                                    </span>
                                    <span className="text-[9px] px-1.5 py-0.5 rounded-full flex-shrink-0"
                                        style={{ background: 'rgba(91,140,255,0.1)', color: '#5b8cff' }}>
                                        custom
                                    </span>
                                    {isApplied && <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: '#5b8cff' }} />}
                                    {isApplying && <span className="text-[10px]" style={{ color: '#5b8cff' }}>…</span>}
                                </button>
                            );
                        })}
                    </div>
                )}

                {/* Google Fonts by category */}
                {grouped.map(({ cat, fonts }) => (
                    <div key={cat}>
                        {!search && (
                            <div className="px-3 pt-3.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em]"
                                style={{ color: '#666' }}>
                                {CATEGORY_LABELS[cat]}
                            </div>
                        )}
                        {fonts.map(font => {
                            const isApplied = font.family.toLowerCase() === currentFamily.toLowerCase();
                            const isApplying = applying === font.family;
                            return (
                                <button
                                    key={font.family}
                                    onClick={() => applyGoogle(font)}
                                    disabled={!!applying}
                                    className={`w-full flex items-center gap-2.5 px-3 py-[8px] transition-colors duration-150 disabled:opacity-50 ${!isApplied ? 'hover:bg-white/[0.04]' : ''}`}
                                    style={{ background: isApplied ? 'rgba(91,140,255,0.08)' : undefined }}
                                >
                                    <span
                                        className="flex-1 text-left truncate"
                                        style={{
                                            fontFamily: font.cssStack,
                                            fontSize: font.category === 'display' ? 15 : 13,
                                            color: isApplied ? '#e0e0e0' : '#a0a0a0',
                                            letterSpacing: font.category === 'display' ? '0.02em' : undefined,
                                        }}
                                    >
                                        {font.family}
                                    </span>
                                    {isApplied && <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: '#5b8cff' }} />}
                                    {isApplying && <span className="text-[10px]" style={{ color: '#5b8cff' }}>…</span>}
                                </button>
                            );
                        })}
                    </div>
                ))}

                {/* Empty search state */}
                {filteredCustom.length === 0 && grouped.length === 0 && (
                    <div className="px-4 py-8 text-center">
                        <p className="text-[12px]" style={{ color: '#666' }}>No fonts match "{search}"</p>
                    </div>
                )}
                <div className="h-2" />
            </div>
        </div>,
        document.body,
    );
}

// ─── BrandingPanel ────────────────────────────────────────────────────────────

const BrandingPanel = observer(() => {
    const projectStore = useProjectStore();
    const projectId = projectStore.project?.id;
    const panelRef = useRef<HTMLDivElement>(null);

    const [openPicker, setOpenPicker] = useState<{ variable: string; value: string; rect: DOMRect } | null>(null);
    const [openFontPicker, setOpenFontPicker] = useState<{ variable: string; target: 'sans' | 'mono'; family: string; rect: DOMRect } | null>(null);
    const [showAddVar, setShowAddVar] = useState(false);
    const [colorTab, setColorTab] = useState<'essentials' | 'custom' | 'all'>('essentials');
    const [isDarkMode, setIsDarkMode] = useState(false);

    // Font upload state
    const [inlineUploadFile, setInlineUploadFile] = useState<File | null>(null);
    const [inlineUploadFamily, setInlineUploadFamily] = useState('');
    const [inlineUploadTarget, setInlineUploadTarget] = useState<'sans' | 'mono'>('sans');
    const [inlineIsDrag, setInlineIsDrag] = useState(false);
    const [inlineUploadBusy, setInlineUploadBusy] = useState(false);
    const inlineFileRef = useRef<HTMLInputElement>(null);
    const uploadFormRef = useRef<HTMLDivElement>(null);
    const [sidebarWidth, setSidebarWidth] = useState(300);

    // Debounce ref for color picker — prevents file corruption from rapid writes
    const colorDebounceRef = useRef<{ timer: ReturnType<typeof setTimeout>; variable: string; value: string } | null>(null);

    // Load font previews
    useEffect(() => {
        if (typeof document === 'undefined' || document.getElementById('bk-fonts')) return;
        const link = Object.assign(document.createElement('link'), {
            id: 'bk-fonts', rel: 'stylesheet', href: FONTS_PRELOAD_URL,
        });
        document.head.appendChild(link);
    }, []);

    // Track sidebar width for floating picker positioning
    useEffect(() => {
        const update = () => {
            const w = panelRef.current?.getBoundingClientRect().right ?? 300;
            setSidebarWidth(w);
        };
        update();
        const obs = new ResizeObserver(update);
        if (panelRef.current) obs.observe(panelRef.current);
        return () => obs.disconnect();
    }, []);

    // Fetch CSS vars and custom fonts on mount
    useEffect(() => {
        if (projectId) {
            projectStore.fetchGlobalsCss(projectId);
            projectStore.fetchCustomFonts(projectId);
        }
    }, [projectId]);

    // Load @font-face for custom fonts so they preview in the picker
    useEffect(() => {
        if (!projectId || projectStore.customFonts.length === 0) return;
        const styleId = 'bk-custom-fonts';
        let style = document.getElementById(styleId) as HTMLStyleElement | null;
        if (!style) {
            style = document.createElement('style');
            style.id = styleId;
            document.head.appendChild(style);
        }
        const faces = projectStore.customFonts.map(f =>
            `@font-face { font-family: '${f.family}'; src: url('${projectStore.getFontFileUrl(projectId, f.filename)}') format('${f.format}'); font-display: swap; }`
        ).join('\n');
        style.textContent = faces;
    }, [projectId, projectStore.customFonts]);

    // Choose light or dark variable set based on toggle
    const vars = isDarkMode ? projectStore.darkCssVariables : projectStore.cssVariables;
    const colorVars = Object.entries(vars).filter(([, v]) => isColorValue(v));

    // Check if dark variables exist (to decide whether to show toggle)
    const hasDarkVars = Object.keys(projectStore.darkCssVariables).length > 0;

    // ── Handlers ──────────────────────────────────────────────────────

    const handleColorApply = useCallback(async (variable: string, value: string) => {
        if (!projectId) return;
        try { await projectStore.updateGlobalsCss(projectId, [{ variable, value }]); }
        catch { toast.error('Failed to update color'); }
    }, [projectId]);

    const handleTokenApply = useCallback(async (variable: string, value: string) => {
        if (!projectId) return;
        try { await projectStore.updateGlobalsCss(projectId, [{ variable, value }]); }
        catch { toast.error('Failed to update token'); }
    }, [projectId]);

    const handleSelectFont = useCallback(async (font: FontOption) => {
        if (!projectId || !openFontPicker) return;
        try {
            await projectStore.updateGlobalsCss(projectId, [{
                variable: openFontPicker.variable,
                value: font.cssStack,
                import_url: buildGoogleFontImportUrl(font.family, font.weights),
            }]);
            toast.success(`Font "${font.family}" applied`);
        } catch {
            toast.error('Failed to apply font');
        }
    }, [projectId, openFontPicker]);

    const handleSelectCustomFont = useCallback(async (font: CustomFont) => {
        if (!projectId || !openFontPicker) return;
        const fallback = openFontPicker.target === 'mono' ? 'monospace' : 'sans-serif';
        const cssStack = `'${font.family}', ${fallback}`;
        try {
            await projectStore.updateGlobalsCss(projectId, [{
                variable: openFontPicker.variable,
                value: cssStack,
            }]);
            toast.success(`Font "${font.family}" applied`);
        } catch {
            toast.error('Failed to apply font');
        }
    }, [projectId, openFontPicker]);

    const handleUploadFont = useCallback(async (file: File, family: string, target: 'sans' | 'mono') => {
        if (!projectId) return;
        try {
            await projectStore.uploadFont(projectId, file, family, target);
            toast.success(`"${family}" applied`);
        } catch {
            toast.error('Failed to upload font');
        }
    }, [projectId]);

    const handleAddVar = useCallback(async (name: string, value: string) => {
        if (!projectId) return;
        await projectStore.addCssVariable(projectId, name, value);
        toast.success(`${name} added`);
        setShowAddVar(false);
    }, [projectId]);

    const handleDeleteVar = useCallback(async (variable: string) => {
        if (!projectId) return;
        await projectStore.deleteCssVariable(projectId, variable);
        toast.success(`${variable} removed`);
    }, [projectId]);

    // ── Render ────────────────────────────────────────────────────────

    // Loading skeleton
    if (projectStore.isLoadingCss && colorVars.length === 0) {
        return (
            <div className="p-3 space-y-2" ref={panelRef}>
                <div className="h-4 w-20 rounded animate-pulse mt-4 mb-2" style={{ background: 'rgba(255,255,255,0.04)' }} />
                {[...Array(6)].map((_, i) => (
                    <div key={i} className="flex items-center gap-3 py-[7px]">
                        <div className="w-[22px] h-[22px] rounded-[5px] animate-pulse" style={{ background: 'rgba(255,255,255,0.04)' }} />
                        <div className="flex-1 h-3 rounded animate-pulse" style={{ background: 'rgba(255,255,255,0.03)' }} />
                        <div className="w-14 h-3 rounded animate-pulse" style={{ background: 'rgba(255,255,255,0.02)' }} />
                    </div>
                ))}
            </div>
        );
    }

    // Empty state
    if (!projectStore.isLoadingCss && colorVars.length === 0) {
        return (
            <div className="px-4 py-8 text-center" ref={panelRef}>
                <div className="w-10 h-10 mx-auto mb-3 rounded-lg flex items-center justify-center"
                    style={{ background: 'rgba(255,255,255,0.04)' }}>
                    <SwatchIconSmall />
                </div>
                <p className="text-[12px] font-medium mb-1" style={{ color: '#999' }}>
                    No design tokens yet
                </p>
                <p className="text-[11px] leading-relaxed" style={{ color: '#555' }}>
                    Your project may still be setting up. Tokens will appear here once globals.css is ready.
                </p>
            </div>
        );
    }

    // Split color vars
    const essentialColorVars = ESSENTIAL_COLOR_VARS
        .filter(v => vars[v] !== undefined && isColorValue(vars[v]))
        .map(v => [v, vars[v]] as [string, string]);
    const customColorVars = colorVars.filter(([k]) => !STANDARD_VARS.has(k));

    return (
        <div className="flex-1 min-h-0 flex flex-col overflow-y-auto pb-12 scrollbar-thin" ref={panelRef}>

            {/* ── Panel Header ─────────────────────────────────────── */}
            <div className="px-3 pt-4 pb-1">
                <h2 className="text-[13px] font-semibold tracking-tight" style={{ color: '#d0d0d0' }}>
                    Brand Kit
                </h2>
            </div>

            {/* ── COLORS ───────────────────────────────────────────── */}
            <SectionLabel
                count={colorVars.length}
                action={hasDarkVars ? (
                    <div className="flex items-center rounded-md overflow-hidden"
                        style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
                        <button
                            onClick={() => setIsDarkMode(false)}
                            className="px-1.5 py-1 transition-colors duration-150"
                            style={{
                                background: !isDarkMode ? 'rgba(255,255,255,0.1)' : 'transparent',
                                color: !isDarkMode ? '#d0d0d0' : '#555',
                            }}
                            title="Light mode variables"
                        >
                            <SunIcon className="w-3 h-3" />
                        </button>
                        <div style={{ width: 1, background: 'rgba(255,255,255,0.08)', alignSelf: 'stretch' }} />
                        <button
                            onClick={() => setIsDarkMode(true)}
                            className="px-1.5 py-1 transition-colors duration-150"
                            style={{
                                background: isDarkMode ? 'rgba(255,255,255,0.1)' : 'transparent',
                                color: isDarkMode ? '#d0d0d0' : '#555',
                            }}
                            title="Dark mode variables"
                        >
                            <MoonIcon className="w-3 h-3" />
                        </button>
                    </div>
                ) : undefined}
            >
                Colors
            </SectionLabel>

            {/* Tab bar */}
            <div className="flex items-center gap-1 px-3 mb-2">
                {(['essentials', 'custom', 'all'] as const).map(tab => {
                    const isActive = colorTab === tab;
                    return (
                        <button
                            key={tab}
                            onClick={() => setColorTab(tab)}
                            className="px-2.5 py-[5px] rounded-md text-[11px] capitalize transition-all duration-150"
                            style={{
                                background: isActive ? 'rgba(255,255,255,0.08)' : 'transparent',
                                color: isActive ? '#d0d0d0' : '#666',
                                fontWeight: isActive ? 500 : 400,
                            }}
                        >
                            {tab}
                        </button>
                    );
                })}
                <div className="flex-1" />
                {colorTab === 'custom' && (
                    <button
                        onClick={() => setShowAddVar(v => !v)}
                        className="w-6 h-6 flex items-center justify-center rounded-md transition-colors duration-150 hover:bg-white/[0.05]"
                        style={{ color: showAddVar ? '#5b8cff' : '#666' }}
                        title="Add custom variable"
                    >
                        <PlusIcon className="w-4 h-4" />
                    </button>
                )}
            </div>

            {/* Color list */}
            {(colorTab === 'essentials' ? essentialColorVars : colorTab === 'custom' ? customColorVars : colorVars)
                .map(([varName, val]) => {
                    const isActive = openPicker?.variable === varName;
                    const displayValue = isActive ? (openPicker?.value ?? val) : val;
                    const isCustom = !STANDARD_VARS.has(varName);
                    return (
                        <ColorRow
                            key={varName}
                            variable={varName}
                            displayValue={displayValue}
                            isActive={isActive}
                            isCustom={isCustom}
                            onActivate={(variable, value, rect) =>
                                setOpenPicker(isActive ? null : { variable, value, rect })
                            }
                            onDelete={isCustom ? handleDeleteVar : undefined}
                        />
                    );
                })
            }

            {/* Empty custom state */}
            {colorTab === 'custom' && customColorVars.length === 0 && !showAddVar && (
                <div className="mx-3 mb-1 px-3 py-5 rounded-lg text-center"
                    style={{ border: '1px dashed rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.01)' }}>
                    <p className="text-[11px]" style={{ color: '#666' }}>No custom variables yet</p>
                    <p className="text-[10px] mt-1" style={{ color: '#444' }}>Click + to add one</p>
                </div>
            )}

            {/* Add variable form */}
            {showAddVar && (
                <div className="mt-1">
                    <AddVarForm onAdd={handleAddVar} onCancel={() => setShowAddVar(false)} />
                </div>
            )}

            {/* ── TYPOGRAPHY ───────────────────────────────────────── */}
            <SectionLabel>Typography</SectionLabel>

            {FONT_VARS.filter(({ variable }) => projectStore.cssVariables[variable] !== undefined).map(({ label, variable, target }) => {
                const cssStack = vars[variable] ?? '';
                const family = extractFontFamily(cssStack) || (target === 'mono' ? 'monospace' : 'sans-serif');
                const fontOpt = findFontOption(cssStack);
                const isOpen = openFontPicker?.variable === variable;

                return (
                    <button
                        key={variable}
                        className={`relative w-full flex items-center gap-3 px-3 py-2 transition-colors duration-150 ${!isOpen ? 'hover:bg-white/[0.03]' : ''}`}
                        style={{ background: isOpen ? 'rgba(91,140,255,0.06)' : undefined }}
                        onClick={e => {
                            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                            setOpenFontPicker(isOpen ? null : { variable, target, family, rect });
                        }}
                    >
                        {isOpen && (
                            <div className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full"
                                style={{ background: '#5b8cff', boxShadow: '0 0 8px rgba(91,140,255,0.25)' }} />
                        )}
                        <div
                            className="w-[22px] h-[22px] rounded-[5px] flex-shrink-0 flex items-center justify-center text-[8px] font-bold"
                            style={{
                                background: 'rgba(255,255,255,0.06)',
                                color: '#808080',
                                fontFamily: fontOpt?.cssStack || undefined,
                            }}
                        >
                            Aa
                        </div>
                        <span
                            className="flex-1 text-left text-[12px] leading-none truncate font-medium"
                            style={{ color: isOpen ? '#e0e0e0' : '#b0b0b0', fontFamily: fontOpt?.cssStack || undefined }}
                        >
                            {family}
                        </span>
                        <span className="text-[10px] flex-shrink-0" style={{ color: '#555' }}>{label}</span>
                    </button>
                );
            })}

            {/* ── Font Upload ──────────────────────────────────────── */}
            <SectionLabel>Upload Custom Font</SectionLabel>

            <div
                ref={uploadFormRef}
                className="mx-3 space-y-3"
                onDrop={e => { e.preventDefault(); setInlineIsDrag(false); const f = e.dataTransfer.files[0]; if (f) { setInlineUploadFile(f); if (!inlineUploadFamily) setInlineUploadFamily(f.name.replace(/\.[^.]+$/, '')); } }}
                onDragOver={e => { e.preventDefault(); setInlineIsDrag(true); }}
                onDragLeave={() => setInlineIsDrag(false)}
            >
                {/* Drop zone */}
                <div
                    role="button"
                    tabIndex={0}
                    onClick={() => inlineFileRef.current?.click()}
                    onKeyDown={e => { if (e.key === 'Enter') inlineFileRef.current?.click(); }}
                    className="rounded-lg px-4 py-5 flex flex-col items-center gap-2 cursor-pointer transition-all duration-150 hover:bg-white/[0.03]"
                    style={{
                        border: `1.5px dashed ${inlineIsDrag ? 'rgba(91,140,255,0.5)' : inlineUploadFile ? 'rgba(91,140,255,0.25)' : 'rgba(255,255,255,0.1)'}`,
                        background: inlineIsDrag ? 'rgba(91,140,255,0.04)' : 'rgba(255,255,255,0.02)',
                    }}
                >
                    <ArrowUpTrayIcon className="w-5 h-5" style={{ color: inlineUploadFile ? '#5b8cff' : '#555' }} />
                    {inlineUploadFile ? (
                        <div className="flex items-center gap-2 max-w-full">
                            <span className="text-[12px] truncate" style={{ color: '#b0b0b0' }}>
                                {inlineUploadFile.name}
                            </span>
                            <div
                                role="button"
                                tabIndex={0}
                                onClick={e => { e.stopPropagation(); setInlineUploadFile(null); setInlineUploadFamily(''); }}
                                onKeyDown={e => { if (e.key === 'Enter') { e.stopPropagation(); setInlineUploadFile(null); setInlineUploadFamily(''); } }}
                                className="p-0.5 rounded hover:bg-white/[0.08] transition-colors cursor-pointer flex-shrink-0"
                                style={{ color: '#666' }}
                            >
                                <XMarkIcon className="w-3.5 h-3.5" />
                            </div>
                        </div>
                    ) : (
                        <>
                            <p className="text-[12px]" style={{ color: '#888' }}>
                                Drop font file or <span style={{ color: '#5b8cff' }}>browse</span>
                            </p>
                            <p className="text-[10px]" style={{ color: '#555' }}>.woff2 · .ttf · .otf</p>
                        </>
                    )}
                    <input ref={inlineFileRef} type="file" accept=".woff2,.woff,.ttf,.otf" className="hidden"
                        onChange={e => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            if (f.size > 5 * 1024 * 1024) {
                                toast.error('Font file too large. Maximum size is 5 MB.');
                                e.target.value = '';
                                return;
                            }
                            setInlineUploadFile(f);
                            if (!inlineUploadFamily) setInlineUploadFamily(f.name.replace(/\.[^.]+$/, ''));
                        }} />
                </div>

                {/* Font preview */}
                {inlineUploadFile && inlineUploadFamily && (
                    <div className="rounded-lg px-4 py-3" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                        <p className="text-[16px] truncate" style={{ color: '#c0c0c0' }}>
                            The quick brown fox jumps
                        </p>
                        <p className="text-[10px] mt-1" style={{ color: '#555' }}>
                            Preview available after upload
                        </p>
                    </div>
                )}

                {/* Family name input */}
                <div>
                    <label className="text-[10px] font-medium uppercase tracking-wider block mb-1.5" style={{ color: '#666' }}>
                        Font Family Name
                    </label>
                    <input
                        placeholder="e.g. NotoSans"
                        value={inlineUploadFamily}
                        onChange={e => setInlineUploadFamily(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg text-[12px] bg-transparent focus:outline-none transition-colors"
                        style={{ color: '#b0b0b0', border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.02)' }}
                    />
                </div>

                {/* Apply to target */}
                <div>
                    <label className="text-[10px] font-medium uppercase tracking-wider block mb-1.5" style={{ color: '#666' }}>
                        Apply to
                    </label>
                    <div className="flex gap-2">
                        {([
                            { key: 'sans' as const, label: 'Body Text', desc: '--font-sans' },
                            { key: 'mono' as const, label: 'Code', desc: '--font-mono' },
                        ]).map(t => (
                            <button key={t.key} onClick={() => setInlineUploadTarget(t.key)}
                                className="flex-1 py-2.5 rounded-lg text-center transition-all duration-150"
                                style={{
                                    background: inlineUploadTarget === t.key ? 'rgba(91,140,255,0.1)' : 'rgba(255,255,255,0.03)',
                                    color: inlineUploadTarget === t.key ? '#d0d0d0' : '#666',
                                    border: `1px solid ${inlineUploadTarget === t.key ? 'rgba(91,140,255,0.25)' : 'rgba(255,255,255,0.06)'}`,
                                }}>
                                <span className="text-[11px] font-medium block">{t.label}</span>
                                <span className="text-[9px] block mt-0.5 opacity-50">{t.desc}</span>
                            </button>
                        ))}
                    </div>
                    <p className="text-[9px] mt-1.5" style={{ color: '#444' }}>
                        After upload, apply to other variables via the picker above
                    </p>
                </div>

                {/* Upload button */}
                <button
                    onClick={async () => {
                        if (!inlineUploadFile || !inlineUploadFamily.trim()) return;
                        setInlineUploadBusy(true);
                        try {
                            await handleUploadFont(inlineUploadFile, inlineUploadFamily.trim(), inlineUploadTarget);
                            setInlineUploadFile(null); setInlineUploadFamily('');
                        } finally { setInlineUploadBusy(false); }
                    }}
                    disabled={!inlineUploadFile || !inlineUploadFamily.trim() || inlineUploadBusy}
                    className="w-full py-2.5 rounded-lg text-[12px] font-semibold transition-all duration-150 disabled:cursor-not-allowed"
                    style={{
                        color: (!inlineUploadFile || !inlineUploadFamily.trim() || inlineUploadBusy) ? '#444' : '#fff',
                        background: (!inlineUploadFile || !inlineUploadFamily.trim() || inlineUploadBusy)
                            ? 'rgba(255,255,255,0.04)'
                            : 'rgba(91,140,255,0.2)',
                        border: `1px solid ${(!inlineUploadFile || !inlineUploadFamily.trim() || inlineUploadBusy)
                            ? 'rgba(255,255,255,0.06)'
                            : 'rgba(91,140,255,0.3)'}`,
                    }}
                >
                    {inlineUploadBusy ? 'Uploading…' : 'Upload & Apply'}
                </button>
            </div>

            {/* ── TOKENS (always from :root, not affected by dark mode) ── */}
            {projectStore.cssVariables['--radius'] !== undefined && (
                <>
                    <SectionLabel>Tokens</SectionLabel>
                    <RadiusPicker value={projectStore.cssVariables['--radius']} onApply={handleTokenApply} />
                </>
            )}

            {/* ── Floating color picker (debounced — visual first, API after 500ms) */}
            {openPicker && (
                <FloatingPicker
                    variable={openPicker.variable}
                    value={openPicker.value}
                    anchorRect={openPicker.rect}
                    sidebarWidth={sidebarWidth}
                    onChange={v => {
                        // Instant visual update (local state only, no API call)
                        setOpenPicker(prev => prev ? { ...prev, value: v } : null);

                        // Debounce the actual backend write
                        if (colorDebounceRef.current?.timer) clearTimeout(colorDebounceRef.current.timer);
                        colorDebounceRef.current = {
                            variable: openPicker.variable,
                            value: v,
                            timer: setTimeout(() => {
                                handleColorApply(openPicker.variable, v);
                                colorDebounceRef.current = null;
                            }, 1000),
                        };
                    }}
                    onClose={() => {
                        // Flush any pending debounced write immediately on close
                        if (colorDebounceRef.current) {
                            clearTimeout(colorDebounceRef.current.timer);
                            handleColorApply(colorDebounceRef.current.variable, colorDebounceRef.current.value);
                            colorDebounceRef.current = null;
                        }
                        setOpenPicker(null);
                    }}
                />
            )}

            {/* ── Font picker dropdown ─────────────────────────────── */}
            {openFontPicker && (
                <FontPickerDropdown
                    variable={openFontPicker.variable}
                    target={openFontPicker.target}
                    currentFamily={openFontPicker.family}
                    anchorRect={openFontPicker.rect}
                    sidebarWidth={sidebarWidth}
                    customFonts={projectStore.customFonts}
                    onSelect={handleSelectFont}
                    onSelectCustom={handleSelectCustomFont}
                    onClose={() => setOpenFontPicker(null)}
                />
            )}
        </div>
    );
});

function SwatchIconSmall() {
    return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
        </svg>
    );
}

export default BrandingPanel;
