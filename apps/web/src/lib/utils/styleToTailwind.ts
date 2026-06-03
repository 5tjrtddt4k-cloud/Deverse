export const specialAttribute = [
    '@charset',
    '@font-face',
    '@import',
    '@keyframes'
];

// ============================================================================
// Tailwind Scale Maps — prefer named classes over arbitrary values
// ============================================================================

/** Tailwind default spacing scale: px → token  (e.g. 16 → "4") */
const SPACING_SCALE: Record<number, string> = {
    0: '0', 1: 'px', 2: '0.5', 4: '1', 6: '1.5', 8: '2', 10: '2.5',
    12: '3', 14: '3.5', 16: '4', 20: '5', 24: '6', 28: '7', 32: '8',
    36: '9', 40: '10', 44: '11', 48: '12', 52: '13', 56: '14', 60: '15',
    64: '16', 72: '18', 80: '20', 96: '24', 128: '32', 160: '40', 192: '48',
    224: '56', 256: '64', 288: '72', 320: '80', 384: '96',
};

const FONT_SIZE_MAP: Record<string, string> = {
    '12px': 'text-xs', '14px': 'text-sm', '16px': 'text-base', '18px': 'text-lg',
    '20px': 'text-xl', '24px': 'text-2xl', '30px': 'text-3xl', '36px': 'text-4xl',
    '48px': 'text-5xl', '60px': 'text-6xl', '72px': 'text-7xl', '96px': 'text-8xl',
    '128px': 'text-9xl',
    '0.75rem': 'text-xs', '0.875rem': 'text-sm', '1rem': 'text-base', '1.125rem': 'text-lg',
    '1.25rem': 'text-xl', '1.5rem': 'text-2xl', '1.875rem': 'text-3xl', '2.25rem': 'text-4xl',
    '3rem': 'text-5xl', '3.75rem': 'text-6xl', '4.5rem': 'text-7xl', '6rem': 'text-8xl',
    '8rem': 'text-9xl',
};

const FONT_FAMILY_MAP: Record<string, string> = {
    'sans-serif': 'font-sans', 'serif': 'font-serif', 'monospace': 'font-mono',
    'ui-sans-serif': 'font-sans', 'ui-serif': 'font-serif', 'ui-monospace': 'font-mono',
    'system-ui': 'font-sans',
};

const LINE_HEIGHT_MAP: Record<string, string> = {
    '1': 'leading-none', '1.25': 'leading-tight', '1.375': 'leading-snug',
    '1.5': 'leading-normal', '1.625': 'leading-relaxed', '2': 'leading-loose',
    '12px': 'leading-3', '16px': 'leading-4', '20px': 'leading-5', '24px': 'leading-6',
    '28px': 'leading-7', '32px': 'leading-8', '36px': 'leading-9', '40px': 'leading-10',
    '.75rem': 'leading-3', '1rem': 'leading-4', '1.25rem': 'leading-5', '1.5rem': 'leading-6',
    '1.75rem': 'leading-7', '2rem': 'leading-8', '2.25rem': 'leading-9', '2.5rem': 'leading-10',
};

const LETTER_SPACING_MAP: Record<string, string> = {
    '-0.05em': 'tracking-tighter', '-0.025em': 'tracking-tight', '0em': 'tracking-normal',
    '0': 'tracking-normal', '0.025em': 'tracking-wide', '0.05em': 'tracking-wider',
    '0.1em': 'tracking-widest',
};

const BORDER_RADIUS_MAP: Record<string, string> = {
    '0': 'rounded-none', '0px': 'rounded-none',
    '2px': 'rounded-sm', '0.125rem': 'rounded-sm',
    '4px': 'rounded', '0.25rem': 'rounded',
    '6px': 'rounded-md', '0.375rem': 'rounded-md',
    '8px': 'rounded-lg', '0.5rem': 'rounded-lg',
    '12px': 'rounded-xl', '0.75rem': 'rounded-xl',
    '16px': 'rounded-2xl', '1rem': 'rounded-2xl',
    '24px': 'rounded-3xl', '1.5rem': 'rounded-3xl',
    '9999px': 'rounded-full', '50%': 'rounded-full',
};

const BORDER_WIDTH_MAP: Record<string, string> = {
    '0': 'border-0', '0px': 'border-0',
    '1px': 'border', '2px': 'border-2', '4px': 'border-4', '8px': 'border-8',
};

const OPACITY_MAP: Record<string, string> = {
    '0': 'opacity-0', '0.05': 'opacity-5', '0.1': 'opacity-10', '0.15': 'opacity-15',
    '0.2': 'opacity-20', '0.25': 'opacity-25', '0.3': 'opacity-30', '0.35': 'opacity-35',
    '0.4': 'opacity-40', '0.45': 'opacity-45', '0.5': 'opacity-50', '0.55': 'opacity-55',
    '0.6': 'opacity-60', '0.65': 'opacity-65', '0.7': 'opacity-70', '0.75': 'opacity-75',
    '0.8': 'opacity-80', '0.85': 'opacity-85', '0.9': 'opacity-90', '0.95': 'opacity-95',
    '1': 'opacity-100',
};

const Z_INDEX_MAP: Record<string, string> = {
    'auto': 'z-auto', '0': 'z-0', '10': 'z-10', '20': 'z-20',
    '30': 'z-30', '40': 'z-40', '50': 'z-50',
};

const SHADOW_MAP: Record<string, string> = {
    'none': 'shadow-none',
    '0 1px 2px 0 rgb(0 0 0 / 0.05)': 'shadow-sm',
    '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)': 'shadow',
    '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)': 'shadow-md',
    '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)': 'shadow-lg',
    '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)': 'shadow-xl',
    '0 25px 50px -12px rgb(0 0 0 / 0.25)': 'shadow-2xl',
    'inset 0 2px 4px 0 rgb(0 0 0 / 0.05)': 'shadow-inner',
};

/** Tailwind default color palette — hex → name */
const NAMED_COLORS: Record<string, string> = {
    '#000000': 'black', '#000': 'black', 'black': 'black',
    '#ffffff': 'white', '#fff': 'white', 'white': 'white',
    'transparent': 'transparent', 'currentcolor': 'current', 'currentColor': 'current',
    'inherit': 'inherit',
    // Slate
    '#f8fafc': 'slate-50', '#f1f5f9': 'slate-100', '#e2e8f0': 'slate-200',
    '#cbd5e1': 'slate-300', '#94a3b8': 'slate-400', '#64748b': 'slate-500',
    '#475569': 'slate-600', '#334155': 'slate-700', '#1e293b': 'slate-800',
    '#0f172a': 'slate-900', '#020617': 'slate-950',
    // Gray
    '#f9fafb': 'gray-50', '#f3f4f6': 'gray-100', '#e5e7eb': 'gray-200',
    '#d1d5db': 'gray-300', '#9ca3af': 'gray-400', '#6b7280': 'gray-500',
    '#4b5563': 'gray-600', '#374151': 'gray-700', '#1f2937': 'gray-800',
    '#111827': 'gray-900', '#030712': 'gray-950',
    // Zinc
    '#fafafa': 'zinc-50', '#f4f4f5': 'zinc-100', '#e4e4e7': 'zinc-200',
    '#d4d4d8': 'zinc-300', '#a1a1aa': 'zinc-400', '#71717a': 'zinc-500',
    '#52525b': 'zinc-600', '#3f3f46': 'zinc-700', '#27272a': 'zinc-800',
    '#18181b': 'zinc-900', '#09090b': 'zinc-950',
    // Neutral
    '#fafaf9': 'neutral-50', '#f5f5f4': 'neutral-100', '#e7e5e4': 'neutral-200',
    '#d6d3d1': 'neutral-300', '#a8a29e': 'neutral-400', '#737373': 'neutral-500',
    '#525252': 'neutral-600', '#404040': 'neutral-700', '#262626': 'neutral-800',
    '#171717': 'neutral-900', '#0a0a0a': 'neutral-950',
    // Red
    '#fef2f2': 'red-50', '#fee2e2': 'red-100', '#fecaca': 'red-200',
    '#fca5a5': 'red-300', '#f87171': 'red-400', '#ef4444': 'red-500',
    '#dc2626': 'red-600', '#b91c1c': 'red-700', '#991b1b': 'red-800',
    '#7f1d1d': 'red-900', '#450a0a': 'red-950',
    // Orange
    '#fff7ed': 'orange-50', '#ffedd5': 'orange-100', '#fed7aa': 'orange-200',
    '#fdba74': 'orange-300', '#fb923c': 'orange-400', '#f97316': 'orange-500',
    '#ea580c': 'orange-600', '#c2410c': 'orange-700', '#9a3412': 'orange-800',
    '#7c2d12': 'orange-900', '#431407': 'orange-950',
    // Amber / Yellow
    '#fffbeb': 'amber-50', '#fef3c7': 'amber-100', '#fde68a': 'amber-200',
    '#fcd34d': 'amber-300', '#fbbf24': 'amber-400', '#f59e0b': 'amber-500',
    '#d97706': 'amber-600', '#b45309': 'amber-700', '#92400e': 'amber-800',
    '#78350f': 'amber-900', '#451a03': 'amber-950',
    '#fefce8': 'yellow-50', '#fef9c3': 'yellow-100', '#fef08a': 'yellow-200',
    '#fde047': 'yellow-300', '#facc15': 'yellow-400', '#eab308': 'yellow-500',
    '#ca8a04': 'yellow-600', '#a16207': 'yellow-700', '#854d0e': 'yellow-800',
    '#713f12': 'yellow-900', '#422006': 'yellow-950',
    // Green
    '#f0fdf4': 'green-50', '#dcfce7': 'green-100', '#bbf7d0': 'green-200',
    '#86efac': 'green-300', '#4ade80': 'green-400', '#22c55e': 'green-500',
    '#16a34a': 'green-600', '#15803d': 'green-700', '#166534': 'green-800',
    '#14532d': 'green-900', '#052e16': 'green-950',
    // Emerald
    '#ecfdf5': 'emerald-50', '#d1fae5': 'emerald-100', '#a7f3d0': 'emerald-200',
    '#6ee7b7': 'emerald-300', '#34d399': 'emerald-400', '#10b981': 'emerald-500',
    '#059669': 'emerald-600', '#047857': 'emerald-700', '#065f46': 'emerald-800',
    '#064e3b': 'emerald-900', '#022c22': 'emerald-950',
    // Teal
    '#f0fdfa': 'teal-50', '#ccfbf1': 'teal-100', '#99f6e4': 'teal-200',
    '#5eead4': 'teal-300', '#2dd4bf': 'teal-400', '#14b8a6': 'teal-500',
    '#0d9488': 'teal-600', '#0f766e': 'teal-700', '#115e59': 'teal-800',
    '#134e4a': 'teal-900', '#042f2e': 'teal-950',
    // Cyan
    '#ecfeff': 'cyan-50', '#cffafe': 'cyan-100', '#a5f3fc': 'cyan-200',
    '#67e8f9': 'cyan-300', '#22d3ee': 'cyan-400', '#06b6d4': 'cyan-500',
    '#0891b2': 'cyan-600', '#0e7490': 'cyan-700', '#155e75': 'cyan-800',
    '#164e63': 'cyan-900', '#083344': 'cyan-950',
    // Sky
    '#f0f9ff': 'sky-50', '#e0f2fe': 'sky-100', '#bae6fd': 'sky-200',
    '#7dd3fc': 'sky-300', '#38bdf8': 'sky-400', '#0ea5e9': 'sky-500',
    '#0284c7': 'sky-600', '#0369a1': 'sky-700', '#075985': 'sky-800',
    '#0c4a6e': 'sky-900', '#082f49': 'sky-950',
    // Blue
    '#eff6ff': 'blue-50', '#dbeafe': 'blue-100', '#bfdbfe': 'blue-200',
    '#93c5fd': 'blue-300', '#60a5fa': 'blue-400', '#3b82f6': 'blue-500',
    '#2563eb': 'blue-600', '#1d4ed8': 'blue-700', '#1e40af': 'blue-800',
    '#1e3a8a': 'blue-900', '#172554': 'blue-950',
    // Indigo
    '#eef2ff': 'indigo-50', '#e0e7ff': 'indigo-100', '#c7d2fe': 'indigo-200',
    '#a5b4fc': 'indigo-300', '#818cf8': 'indigo-400', '#6366f1': 'indigo-500',
    '#4f46e5': 'indigo-600', '#4338ca': 'indigo-700', '#3730a3': 'indigo-800',
    '#312e81': 'indigo-900', '#1e1b4e': 'indigo-950',
    // Violet
    '#f5f3ff': 'violet-50', '#ede9fe': 'violet-100', '#ddd6fe': 'violet-200',
    '#c4b5fd': 'violet-300', '#a78bfa': 'violet-400', '#8b5cf6': 'violet-500',
    '#7c3aed': 'violet-600', '#6d28d9': 'violet-700', '#5b21b6': 'violet-800',
    '#4c1d95': 'violet-900', '#2e1065': 'violet-950',
    // Purple
    '#faf5ff': 'purple-50', '#f3e8ff': 'purple-100', '#e9d5ff': 'purple-200',
    '#d8b4fe': 'purple-300', '#c084fc': 'purple-400', '#a855f7': 'purple-500',
    '#9333ea': 'purple-600', '#7e22ce': 'purple-700', '#6b21a8': 'purple-800',
    '#581c87': 'purple-900', '#3b0764': 'purple-950',
    // Fuchsia
    '#fdf4ff': 'fuchsia-50', '#fae8ff': 'fuchsia-100', '#f5d0fe': 'fuchsia-200',
    '#f0abfc': 'fuchsia-300', '#e879f9': 'fuchsia-400', '#d946ef': 'fuchsia-500',
    '#c026d3': 'fuchsia-600', '#a21caf': 'fuchsia-700', '#86198f': 'fuchsia-800',
    '#701a75': 'fuchsia-900', '#4a044e': 'fuchsia-950',
    // Pink
    '#fdf2f8': 'pink-50', '#fce7f3': 'pink-100', '#fbcfe8': 'pink-200',
    '#f9a8d4': 'pink-300', '#f472b6': 'pink-400', '#ec4899': 'pink-500',
    '#db2777': 'pink-600', '#be185d': 'pink-700', '#9d174d': 'pink-800',
    '#831843': 'pink-900', '#500724': 'pink-950',
    // Rose
    '#fff1f2': 'rose-50', '#ffe4e6': 'rose-100', '#fecdd3': 'rose-200',
    '#fda4af': 'rose-300', '#fb7185': 'rose-400', '#f43f5e': 'rose-500',
    '#e11d48': 'rose-600', '#be123c': 'rose-700', '#9f1239': 'rose-800',
    '#881337': 'rose-900', '#4c0519': 'rose-950',
};

// ============================================================================
// Helpers
// ============================================================================

function camelToKebab(str: string): string {
    return str.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
}

/** Escape arbitrary value for Tailwind JIT (spaces → underscores, commas → underscores) */
const customVal = (val: string) => val.replace(/\s+/g, '_').replace(/,/g, '_');

/** Extract negative sign: "-10px" → ["-", "10px"] */
const extractNeg = (val: string): ['' | '-', string] =>
    val.startsWith('-') ? ['-', val.slice(1)] : ['', val];

/** Try to map a px value to a Tailwind spacing token */
function pxToSpacing(val: string): string | null {
    const num = parseFloat(val);
    if (isNaN(num) || !val.endsWith('px')) return null;
    return SPACING_SCALE[num] ?? null;
}

/**
 * Convert rgb/rgba string to hex.
 * "rgb(59, 130, 246)" → "#3b82f6"
 * "rgba(59, 130, 246, 0.5)" → { hex: "#3b82f6", opacity: 50 }
 */
function rgbToHex(val: string): { hex: string; opacity?: number } | null {
    const rgbaMatch = val.match(
        /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([\d.]+))?\s*\)$/
    );
    if (!rgbaMatch) return null;

    const r = parseInt(rgbaMatch[1], 10);
    const g = parseInt(rgbaMatch[2], 10);
    const b = parseInt(rgbaMatch[3], 10);
    const a = rgbaMatch[4] !== undefined ? parseFloat(rgbaMatch[4]) : undefined;

    const hex = `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
    const opacity = a !== undefined && a < 1 ? Math.round(a * 100) : undefined;

    return { hex, opacity };
}

/** Resolve a color value to a Tailwind color class */
function resolveColor(val: string, prefix: string): string {
    if (!val) return '';
    const norm = val.toLowerCase().trim();

    // Direct hex/named color lookup
    if (NAMED_COLORS[norm]) return `${prefix}-${NAMED_COLORS[norm]}`;
    if (NAMED_COLORS[val]) return `${prefix}-${NAMED_COLORS[val]}`;

    // Normalize rgb/rgba to hex for lookup
    const parsed = rgbToHex(norm);
    if (parsed) {
        const named = NAMED_COLORS[parsed.hex];
        if (named) {
            const base = `${prefix}-${named}`;
            // Add opacity modifier if present (e.g., bg-blue-500/50)
            return parsed.opacity !== undefined ? `${base}/${parsed.opacity}` : base;
        }
        // No named match — use hex arbitrary value with optional opacity
        const base = `${prefix}-[${parsed.hex}]`;
        return parsed.opacity !== undefined ? `${base}/${parsed.opacity}` : base;
    }

    return `${prefix}-[${customVal(val)}]`;
}

/** Convert a single spacing value to a Tailwind class */
function convertSpacingSingle(val: string, prefix: string): string {
    if (!val) return '';
    if (val === 'auto') return `${prefix}-auto`;
    const [sign, unsigned] = extractNeg(val);
    const token = pxToSpacing(unsigned);
    if (token !== null) return `${sign}${prefix}-${token}`;
    return `${sign}${prefix}-[${customVal(unsigned)}]`;
}

/**
 * Convert a spacing value that may be a shorthand (1-4 values).
 * "10px 20px" → "my-2.5 mx-5" (for margin)
 * Single values pass through directly.
 */
function convertSpacing(val: string, prefix: string): string {
    if (!val) return '';
    const parts = val.trim().split(/\s+/);

    if (parts.length === 1) {
        return convertSpacingSingle(val, prefix);
    }

    // Determine axis prefixes from the base prefix (m→my/mx, p→py/px)
    const yPrefix = `${prefix}y`;
    const xPrefix = `${prefix}x`;
    const tPrefix = `${prefix}t`;
    const rPrefix = `${prefix}r`;
    const bPrefix = `${prefix}b`;
    const lPrefix = `${prefix}l`;

    if (parts.length === 2) {
        // "top/bottom  left/right"
        const y = convertSpacingSingle(parts[0], yPrefix);
        const x = convertSpacingSingle(parts[1], xPrefix);
        return [y, x].filter(Boolean).join(' ');
    }

    if (parts.length === 3) {
        // "top  left/right  bottom"
        const t = convertSpacingSingle(parts[0], tPrefix);
        const x = convertSpacingSingle(parts[1], xPrefix);
        const b = convertSpacingSingle(parts[2], bPrefix);
        return [t, x, b].filter(Boolean).join(' ');
    }

    if (parts.length === 4) {
        // "top right bottom left"
        const t = convertSpacingSingle(parts[0], tPrefix);
        const r = convertSpacingSingle(parts[1], rPrefix);
        const b = convertSpacingSingle(parts[2], bPrefix);
        const l = convertSpacingSingle(parts[3], lPrefix);

        // Collapse if top===bottom and left===right
        if (parts[0] === parts[2] && parts[1] === parts[3]) {
            const y = convertSpacingSingle(parts[0], yPrefix);
            const x = convertSpacingSingle(parts[1], xPrefix);
            return [y, x].filter(Boolean).join(' ');
        }

        return [t, r, b, l].filter(Boolean).join(' ');
    }

    // Fallback for unexpected formats
    return convertSpacingSingle(val, prefix);
}

/** Convert a size value (width/height) to a Tailwind class */
function convertSize(val: string, prefix: string): string {
    if (!val) return '';
    if (val === 'auto') return `${prefix}-auto`;
    if (val === '100%') return `${prefix}-full`;
    if (val === '100vw') return `${prefix}-screen`;
    if (val === '100dvw') return `${prefix}-screen`;
    if (val === '100vh') return prefix === 'h' ? 'h-screen' : `${prefix}-[100vh]`;
    if (val === '100dvh') return prefix === 'h' ? 'h-dvh' : `${prefix}-[100dvh]`;
    if (val === '100svh') return prefix === 'h' ? 'h-svh' : `${prefix}-[100svh]`;
    if (val === 'min-content') return `${prefix}-min`;
    if (val === 'max-content') return `${prefix}-max`;
    if (val === 'fit-content') return `${prefix}-fit`;

    // Percentage fractions
    if (val.endsWith('%')) {
        const pct = parseFloat(val);
        const fracs: Record<number, string> = {
            50: '1/2', 33.33: '1/3', 33.333333: '1/3', 66.67: '2/3', 66.666667: '2/3',
            25: '1/4', 75: '3/4', 20: '1/5', 40: '2/5', 60: '3/5', 80: '4/5',
            16.67: '1/6', 16.666667: '1/6', 83.33: '5/6', 83.333333: '5/6',
        };
        const match = Object.keys(fracs).find(k => Math.abs(parseFloat(k) - pct) < 0.5);
        if (match) return `${prefix}-${fracs[parseFloat(match)]}`;
    }

    // Spacing scale
    const token = pxToSpacing(val);
    if (token !== null) return `${prefix}-${token}`;

    return `${prefix}-[${customVal(val)}]`;
}

/** Convert a position offset (top/right/bottom/left/inset) */
function convertInset(val: string, prefix: string): string {
    if (!val) return '';
    if (val === 'auto') return `${prefix}-auto`;
    if (val === '0' || val === '0px') return `${prefix}-0`;
    if (val === '50%') return `${prefix}-1/2`;
    if (val === '100%') return `${prefix}-full`;
    const [sign, unsigned] = extractNeg(val);
    const token = pxToSpacing(unsigned);
    if (token !== null) return `${sign}${prefix}-${token}`;
    return `${sign}${prefix}-[${customVal(unsigned)}]`;
}

// ============================================================================
// Direct-map lookup tables (value → class)
// ============================================================================

const DIRECT_MAPS: Record<string, Record<string, string>> = {
    display: {
        block: 'block', 'inline-block': 'inline-block', inline: 'inline',
        flex: 'flex', 'inline-flex': 'inline-flex', grid: 'grid',
        'inline-grid': 'inline-grid', contents: 'contents', 'flow-root': 'flow-root',
        'list-item': 'list-item', table: 'table', 'table-cell': 'table-cell',
        'table-row': 'table-row', none: 'hidden', hidden: 'hidden',
    },
    position: {
        static: 'static', relative: 'relative', absolute: 'absolute',
        fixed: 'fixed', sticky: 'sticky',
    },
    visibility: { visible: 'visible', hidden: 'invisible', collapse: 'collapse' },
    float: { left: 'float-left', right: 'float-right', none: 'float-none', start: 'float-start', end: 'float-end' },
    clear: { left: 'clear-left', right: 'clear-right', both: 'clear-both', none: 'clear-none', start: 'clear-start', end: 'clear-end' },
    overflow: { auto: 'overflow-auto', hidden: 'overflow-hidden', visible: 'overflow-visible', scroll: 'overflow-scroll', clip: 'overflow-clip' },
    'overflow-x': { auto: 'overflow-x-auto', hidden: 'overflow-x-hidden', visible: 'overflow-x-visible', scroll: 'overflow-x-scroll', clip: 'overflow-x-clip' },
    'overflow-y': { auto: 'overflow-y-auto', hidden: 'overflow-y-hidden', visible: 'overflow-y-visible', scroll: 'overflow-y-scroll', clip: 'overflow-y-clip' },
    'text-overflow': { ellipsis: 'truncate', clip: 'text-clip' },
    'white-space': { nowrap: 'whitespace-nowrap', pre: 'whitespace-pre', 'pre-wrap': 'whitespace-pre-wrap', 'pre-line': 'whitespace-pre-line', normal: 'whitespace-normal', 'break-spaces': 'whitespace-break-spaces' },
    'word-break': { 'break-all': 'break-all', 'keep-all': 'break-keep', normal: 'break-normal' },
    'overflow-wrap': { 'break-word': 'break-words', normal: 'break-normal', anywhere: 'break-anywhere' },

    // Flexbox
    'flex-direction': { row: 'flex-row', column: 'flex-col', 'row-reverse': 'flex-row-reverse', 'column-reverse': 'flex-col-reverse' },
    'flex-wrap': { wrap: 'flex-wrap', nowrap: 'flex-nowrap', 'wrap-reverse': 'flex-wrap-reverse' },
    'justify-content': { center: 'justify-center', 'flex-start': 'justify-start', 'flex-end': 'justify-end', start: 'justify-start', end: 'justify-end', 'space-between': 'justify-between', 'space-around': 'justify-around', 'space-evenly': 'justify-evenly', normal: 'justify-normal', stretch: 'justify-stretch' },
    'justify-items': { center: 'justify-items-center', start: 'justify-items-start', end: 'justify-items-end', stretch: 'justify-items-stretch', normal: 'justify-items-normal' },
    'justify-self': { center: 'justify-self-center', start: 'justify-self-start', end: 'justify-self-end', stretch: 'justify-self-stretch', auto: 'justify-self-auto' },
    'align-items': { center: 'items-center', 'flex-start': 'items-start', 'flex-end': 'items-end', start: 'items-start', end: 'items-end', baseline: 'items-baseline', stretch: 'items-stretch' },
    'align-content': { center: 'content-center', 'flex-start': 'content-start', 'flex-end': 'content-end', start: 'content-start', end: 'content-end', 'space-between': 'content-between', 'space-around': 'content-around', 'space-evenly': 'content-evenly', stretch: 'content-stretch', baseline: 'content-baseline' },
    'align-self': { auto: 'self-auto', center: 'self-center', 'flex-start': 'self-start', 'flex-end': 'self-end', start: 'self-start', end: 'self-end', baseline: 'self-baseline', stretch: 'self-stretch' },
    'place-items': { center: 'place-items-center', start: 'place-items-start', end: 'place-items-end', baseline: 'place-items-baseline', stretch: 'place-items-stretch' },
    'place-content': { center: 'place-content-center', start: 'place-content-start', end: 'place-content-end', between: 'place-content-between', around: 'place-content-around', evenly: 'place-content-evenly', baseline: 'place-content-baseline', stretch: 'place-content-stretch' },
    'place-self': { auto: 'place-self-auto', center: 'place-self-center', start: 'place-self-start', end: 'place-self-end', stretch: 'place-self-stretch' },

    // Typography
    'text-align': { left: 'text-left', center: 'text-center', right: 'text-right', justify: 'text-justify', start: 'text-start', end: 'text-end' },
    'text-transform': { uppercase: 'uppercase', lowercase: 'lowercase', capitalize: 'capitalize', none: 'normal-case' },
    'text-decoration-line': { underline: 'underline', overline: 'overline', 'line-through': 'line-through', none: 'no-underline' },
    'text-decoration': { underline: 'underline', overline: 'overline', 'line-through': 'line-through', none: 'no-underline' },
    'font-style': { italic: 'italic', normal: 'not-italic' },
    'list-style-type': { none: 'list-none', disc: 'list-disc', decimal: 'list-decimal' },
    'list-style-position': { inside: 'list-inside', outside: 'list-outside' },

    // Background
    'background-size': { auto: 'bg-auto', cover: 'bg-cover', contain: 'bg-contain' },
    'background-position': { center: 'bg-center', top: 'bg-top', bottom: 'bg-bottom', left: 'bg-left', right: 'bg-right', 'left top': 'bg-left-top', 'left bottom': 'bg-left-bottom', 'right top': 'bg-right-top', 'right bottom': 'bg-right-bottom' },
    'background-repeat': { repeat: 'bg-repeat', 'no-repeat': 'bg-no-repeat', 'repeat-x': 'bg-repeat-x', 'repeat-y': 'bg-repeat-y', round: 'bg-repeat-round', space: 'bg-repeat-space' },
    'background-attachment': { fixed: 'bg-fixed', local: 'bg-local', scroll: 'bg-scroll' },
    'background-clip': { 'border-box': 'bg-clip-border', 'padding-box': 'bg-clip-padding', 'content-box': 'bg-clip-content', text: 'bg-clip-text' },
    'background-origin': { 'border-box': 'bg-origin-border', 'padding-box': 'bg-origin-padding', 'content-box': 'bg-origin-content' },

    // Border
    'border-style': { solid: 'border-solid', dashed: 'border-dashed', dotted: 'border-dotted', double: 'border-double', hidden: 'border-hidden', none: 'border-none' },
    'outline-style': { solid: 'outline', dashed: 'outline-dashed', dotted: 'outline-dotted', double: 'outline-double', none: 'outline-none' },

    // Blend modes
    'mix-blend-mode': { normal: 'mix-blend-normal', multiply: 'mix-blend-multiply', screen: 'mix-blend-screen', overlay: 'mix-blend-overlay', darken: 'mix-blend-darken', lighten: 'mix-blend-lighten', 'color-dodge': 'mix-blend-color-dodge', 'color-burn': 'mix-blend-color-burn', 'hard-light': 'mix-blend-hard-light', 'soft-light': 'mix-blend-soft-light', difference: 'mix-blend-difference', exclusion: 'mix-blend-exclusion', hue: 'mix-blend-hue', saturation: 'mix-blend-saturation', color: 'mix-blend-color', luminosity: 'mix-blend-luminosity' },
    'background-blend-mode': { normal: 'bg-blend-normal', multiply: 'bg-blend-multiply', screen: 'bg-blend-screen', overlay: 'bg-blend-overlay', darken: 'bg-blend-darken', lighten: 'bg-blend-lighten', 'color-dodge': 'bg-blend-color-dodge', 'color-burn': 'bg-blend-color-burn' },

    // Cursor / Interaction
    cursor: { auto: 'cursor-auto', default: 'cursor-default', pointer: 'cursor-pointer', wait: 'cursor-wait', text: 'cursor-text', move: 'cursor-move', help: 'cursor-help', 'not-allowed': 'cursor-not-allowed', none: 'cursor-none', 'context-menu': 'cursor-context-menu', progress: 'cursor-progress', cell: 'cursor-cell', crosshair: 'cursor-crosshair', 'vertical-text': 'cursor-vertical-text', alias: 'cursor-alias', copy: 'cursor-copy', 'no-drop': 'cursor-no-drop', grab: 'cursor-grab', grabbing: 'cursor-grabbing', 'all-scroll': 'cursor-all-scroll', 'col-resize': 'cursor-col-resize', 'row-resize': 'cursor-row-resize', 'n-resize': 'cursor-n-resize', 'e-resize': 'cursor-e-resize', 's-resize': 'cursor-s-resize', 'w-resize': 'cursor-w-resize', 'zoom-in': 'cursor-zoom-in', 'zoom-out': 'cursor-zoom-out' },
    'pointer-events': { none: 'pointer-events-none', auto: 'pointer-events-auto' },
    'user-select': { none: 'select-none', text: 'select-text', all: 'select-all', auto: 'select-auto' },
    'touch-action': { auto: 'touch-auto', none: 'touch-none', 'pan-x': 'touch-pan-x', 'pan-y': 'touch-pan-y', 'pinch-zoom': 'touch-pinch-zoom', manipulation: 'touch-manipulation' },
    resize: { none: 'resize-none', both: 'resize', vertical: 'resize-y', horizontal: 'resize-x' },

    // Object fit
    'object-fit': { contain: 'object-contain', cover: 'object-cover', fill: 'object-fill', none: 'object-none', 'scale-down': 'object-scale-down' },

    // Grid auto flow
    'grid-auto-flow': { row: 'grid-flow-row', column: 'grid-flow-col', dense: 'grid-flow-dense', 'row dense': 'grid-flow-row-dense', 'column dense': 'grid-flow-col-dense' },

    // Scroll behavior
    'scroll-behavior': { auto: 'scroll-auto', smooth: 'scroll-smooth' },

    // Transition timing
    'transition-timing-function': { linear: 'ease-linear', ease: 'ease-in-out', 'ease-in': 'ease-in', 'ease-out': 'ease-out', 'ease-in-out': 'ease-in-out' },

    // Transition property
    'transition-property': { all: 'transition-all', none: 'transition-none', opacity: 'transition-opacity', transform: 'transition-transform', shadow: 'transition-shadow', colors: 'transition-colors' },

    // Backface / box-sizing
    'backface-visibility': { hidden: 'backface-hidden', visible: 'backface-visible' },
    'box-sizing': { 'border-box': 'box-border', 'content-box': 'box-content' },
    'box-decoration-break': { clone: 'box-decoration-clone', slice: 'box-decoration-slice' },

    // Table
    'border-collapse': { collapse: 'border-collapse', separate: 'border-separate' },
    'table-layout': { auto: 'table-auto', fixed: 'table-fixed' },
    'caption-side': { top: 'caption-top', bottom: 'caption-bottom' },

    // Appearance / isolation
    appearance: { none: 'appearance-none', auto: 'appearance-auto' },
    isolation: { isolate: 'isolate', auto: 'isolation-auto' },

    // Columns break
    'break-before': { auto: 'break-before-auto', avoid: 'break-before-avoid', all: 'break-before-all', page: 'break-before-page', column: 'break-before-column' },
    'break-after': { auto: 'break-after-auto', avoid: 'break-after-avoid', all: 'break-after-all', page: 'break-after-page', column: 'break-after-column' },
    'break-inside': { auto: 'break-inside-auto', avoid: 'break-inside-avoid', 'avoid-page': 'break-inside-avoid-page', 'avoid-column': 'break-inside-avoid-column' },
};

// ============================================================================
// Function-based handlers (value needs processing)
// ============================================================================

type Handler = (val: string) => string;

const FONT_WEIGHT_MAP: Record<string, string> = {
    '100': 'font-thin', '200': 'font-extralight', '300': 'font-light', '400': 'font-normal',
    '500': 'font-medium', '600': 'font-semibold', '700': 'font-bold', '800': 'font-extrabold',
    '900': 'font-black',
    thin: 'font-thin', extralight: 'font-extralight', light: 'font-light', normal: 'font-normal',
    medium: 'font-medium', semibold: 'font-semibold', bold: 'font-bold', extrabold: 'font-extrabold',
    black: 'font-black',
};

const TRANSITION_DURATION_MAP: Record<string, string> = {
    '0ms': 'duration-0', '0s': 'duration-0', '75ms': 'duration-75', '100ms': 'duration-100',
    '150ms': 'duration-150', '200ms': 'duration-200', '300ms': 'duration-300',
    '500ms': 'duration-500', '700ms': 'duration-700', '1000ms': 'duration-1000', '1s': 'duration-1000',
};

const TRANSITION_DELAY_MAP: Record<string, string> = {
    '0ms': 'delay-0', '0s': 'delay-0', '75ms': 'delay-75', '100ms': 'delay-100',
    '150ms': 'delay-150', '200ms': 'delay-200', '300ms': 'delay-300',
    '500ms': 'delay-500', '700ms': 'delay-700', '1000ms': 'delay-1000', '1s': 'delay-1000',
};

const OUTLINE_WIDTH_MAP: Record<string, string> = {
    '0px': 'outline-0', '0': 'outline-0', '1px': 'outline-1', '2px': 'outline-2', '4px': 'outline-4', '8px': 'outline-8',
};

const OUTLINE_OFFSET_MAP: Record<string, string> = {
    '0px': 'outline-offset-0', '0': 'outline-offset-0', '1px': 'outline-offset-1',
    '2px': 'outline-offset-2', '4px': 'outline-offset-4', '8px': 'outline-offset-8',
};

const ORDER_MAP: Record<string, string> = {
    '1': 'order-1', '2': 'order-2', '3': 'order-3', '4': 'order-4', '5': 'order-5',
    '6': 'order-6', '7': 'order-7', '8': 'order-8', '9': 'order-9', '10': 'order-10',
    '11': 'order-11', '12': 'order-12', '-9999': 'order-first', '9999': 'order-last',
    '0': 'order-none', first: 'order-first', last: 'order-last', none: 'order-none',
};

const GRID_COLS_MAP: Record<string, string> = {
    'repeat(1,minmax(0,1fr))': 'grid-cols-1', 'repeat(2,minmax(0,1fr))': 'grid-cols-2',
    'repeat(3,minmax(0,1fr))': 'grid-cols-3', 'repeat(4,minmax(0,1fr))': 'grid-cols-4',
    'repeat(5,minmax(0,1fr))': 'grid-cols-5', 'repeat(6,minmax(0,1fr))': 'grid-cols-6',
    'repeat(7,minmax(0,1fr))': 'grid-cols-7', 'repeat(8,minmax(0,1fr))': 'grid-cols-8',
    'repeat(9,minmax(0,1fr))': 'grid-cols-9', 'repeat(10,minmax(0,1fr))': 'grid-cols-10',
    'repeat(11,minmax(0,1fr))': 'grid-cols-11', 'repeat(12,minmax(0,1fr))': 'grid-cols-12',
    none: 'grid-cols-none', subgrid: 'grid-cols-subgrid',
};

const GRID_ROWS_MAP: Record<string, string> = {
    'repeat(1,minmax(0,1fr))': 'grid-rows-1', 'repeat(2,minmax(0,1fr))': 'grid-rows-2',
    'repeat(3,minmax(0,1fr))': 'grid-rows-3', 'repeat(4,minmax(0,1fr))': 'grid-rows-4',
    'repeat(5,minmax(0,1fr))': 'grid-rows-5', 'repeat(6,minmax(0,1fr))': 'grid-rows-6',
    none: 'grid-rows-none', subgrid: 'grid-rows-subgrid',
};

const fnHandlers: Record<string, Handler> = {
    // Sizing
    width:          (v) => convertSize(v, 'w'),
    height:         (v) => convertSize(v, 'h'),
    'min-width':    (v) => convertSize(v, 'min-w'),
    'min-height':   (v) => convertSize(v, 'min-h'),
    'max-width':    (v) => {
        const named: Record<string, string> = { none: 'max-w-none', '0px': 'max-w-0', '20rem': 'max-w-xs', '24rem': 'max-w-sm', '28rem': 'max-w-md', '32rem': 'max-w-lg', '36rem': 'max-w-xl', '42rem': 'max-w-2xl', '48rem': 'max-w-3xl', '56rem': 'max-w-4xl', '64rem': 'max-w-5xl', '72rem': 'max-w-6xl', '80rem': 'max-w-7xl', '100%': 'max-w-full', 'min-content': 'max-w-min', 'max-content': 'max-w-max', 'fit-content': 'max-w-fit' };
        return named[v] ?? convertSize(v, 'max-w');
    },
    'max-height':   (v) => convertSize(v, 'max-h'),
    'aspect-ratio': (v) => {
        if (v === 'auto') return 'aspect-auto';
        if (v === '1/1' || v === '1') return 'aspect-square';
        if (v === '16/9') return 'aspect-video';
        return `aspect-[${customVal(v)}]`;
    },

    // Spacing — single-axis
    padding:         (v) => convertSpacing(v, 'p'),
    'padding-top':   (v) => convertSpacing(v, 'pt'),
    'padding-right': (v) => convertSpacing(v, 'pr'),
    'padding-bottom':(v) => convertSpacing(v, 'pb'),
    'padding-left':  (v) => convertSpacing(v, 'pl'),
    margin:          (v) => convertSpacing(v, 'm'),
    'margin-top':    (v) => convertSpacing(v, 'mt'),
    'margin-right':  (v) => convertSpacing(v, 'mr'),
    'margin-bottom': (v) => convertSpacing(v, 'mb'),
    'margin-left':   (v) => convertSpacing(v, 'ml'),
    gap:             (v) => convertSpacing(v, 'gap'),
    'row-gap':       (v) => convertSpacing(v, 'gap-y'),
    'column-gap':    (v) => convertSpacing(v, 'gap-x'),

    // Position offsets
    top:    (v) => convertInset(v, 'top'),
    right:  (v) => convertInset(v, 'right'),
    bottom: (v) => convertInset(v, 'bottom'),
    left:   (v) => convertInset(v, 'left'),
    inset:  (v) => convertInset(v, 'inset'),

    // Typography
    color:           (v) => resolveColor(v, 'text'),
    'font-size':     (v) => FONT_SIZE_MAP[v] ?? `text-[${customVal(v)}]`,
    'font-weight':   (v) => FONT_WEIGHT_MAP[v] ?? `font-[${customVal(v)}]`,
    'line-height':   (v) => LINE_HEIGHT_MAP[v] ?? `leading-[${customVal(v)}]`,
    'letter-spacing':(v) => LETTER_SPACING_MAP[v] ?? `tracking-[${customVal(v)}]`,
    'font-family':   (v) => {
        const first = v.split(',')[0].trim().replace(/['"]/g, '').toLowerCase();
        return FONT_FAMILY_MAP[first] ?? `font-[${customVal(v)}]`;
    },
    'text-decoration-color': (v) => resolveColor(v, 'decoration'),
    'text-underline-offset': (v) => {
        const m: Record<string, string> = { auto: 'underline-offset-auto', '0px': 'underline-offset-0', '1px': 'underline-offset-1', '2px': 'underline-offset-2', '4px': 'underline-offset-4', '8px': 'underline-offset-8' };
        return m[v] ?? `underline-offset-[${v}]`;
    },
    'text-indent': (v) => convertSpacing(v, 'indent'),

    // Background
    'background-color': (v) => resolveColor(v, 'bg'),
    background: (v) => {
        const norm = v.toLowerCase().trim();
        if (norm.startsWith('#') || norm.startsWith('rgb') || norm.startsWith('hsl') || NAMED_COLORS[norm]) {
            return resolveColor(v, 'bg');
        }
        if (v.includes('gradient')) return `bg-[${customVal(v)}]`;
        return `bg-[${customVal(v)}]`;
    },
    'background-image': (v) => v === 'none' ? 'bg-none' : `bg-[${customVal(v)}]`,

    // Opacity
    opacity: (v) => OPACITY_MAP[v] ?? `opacity-[${customVal(v)}]`,

    // Border
    'border-radius': (v) => BORDER_RADIUS_MAP[v] ?? `rounded-[${customVal(v)}]`,
    'border-width':  (v) => BORDER_WIDTH_MAP[v] ?? `border-[${customVal(v)}]`,
    'border-color':  (v) => resolveColor(v, 'border'),
    border: (v) => {
        // Shorthand: e.g. "1px solid #ccc"
        const parts = v.split(/\s+/);
        const classes: string[] = [];
        for (const p of parts) {
            if (/^\d+px$/.test(p)) {
                classes.push(BORDER_WIDTH_MAP[p] ?? `border-[${p}]`);
            } else if (['solid', 'dashed', 'dotted', 'double', 'none', 'hidden'].includes(p)) {
                classes.push(DIRECT_MAPS['border-style'][p] ?? `border-${p}`);
            } else if (p.startsWith('#') || p.startsWith('rgb') || p.startsWith('hsl')) {
                classes.push(resolveColor(p, 'border'));
            }
        }
        return classes.join(' ');
    },
    'border-top-width':    (v) => BORDER_WIDTH_MAP[v] ? `border-t-${BORDER_WIDTH_MAP[v].replace('border-', '')}` : `border-t-[${v}]`,
    'border-right-width':  (v) => BORDER_WIDTH_MAP[v] ? `border-r-${BORDER_WIDTH_MAP[v].replace('border-', '')}` : `border-r-[${v}]`,
    'border-bottom-width': (v) => BORDER_WIDTH_MAP[v] ? `border-b-${BORDER_WIDTH_MAP[v].replace('border-', '')}` : `border-b-[${v}]`,
    'border-left-width':   (v) => BORDER_WIDTH_MAP[v] ? `border-l-${BORDER_WIDTH_MAP[v].replace('border-', '')}` : `border-l-[${v}]`,
    'border-top-color':    (v) => resolveColor(v, 'border-t'),
    'border-right-color':  (v) => resolveColor(v, 'border-r'),
    'border-bottom-color': (v) => resolveColor(v, 'border-b'),
    'border-left-color':   (v) => resolveColor(v, 'border-l'),
    'border-top-left-radius':     (v) => BORDER_RADIUS_MAP[v] ? `rounded-tl-${BORDER_RADIUS_MAP[v].replace('rounded-', '')}` : `rounded-tl-[${v}]`,
    'border-top-right-radius':    (v) => BORDER_RADIUS_MAP[v] ? `rounded-tr-${BORDER_RADIUS_MAP[v].replace('rounded-', '')}` : `rounded-tr-[${v}]`,
    'border-bottom-right-radius': (v) => BORDER_RADIUS_MAP[v] ? `rounded-br-${BORDER_RADIUS_MAP[v].replace('rounded-', '')}` : `rounded-br-[${v}]`,
    'border-bottom-left-radius':  (v) => BORDER_RADIUS_MAP[v] ? `rounded-bl-${BORDER_RADIUS_MAP[v].replace('rounded-', '')}` : `rounded-bl-[${v}]`,

    // Outline
    'outline-width':  (v) => OUTLINE_WIDTH_MAP[v] ?? `outline-[${v}]`,
    'outline-color':  (v) => resolveColor(v, 'outline'),
    'outline-offset': (v) => OUTLINE_OFFSET_MAP[v] ?? `outline-offset-[${v}]`,

    // Shadow
    'box-shadow': (v) => SHADOW_MAP[v] ?? `shadow-[${customVal(v)}]`,

    // Z-index
    'z-index': (v) => Z_INDEX_MAP[v] ?? `z-[${v}]`,

    // Flex shorthand
    flex: (v) => {
        if (v === '1' || v === '1 1 0%') return 'flex-1';
        if (v === 'auto' || v === '1 1 auto') return 'flex-auto';
        if (v === 'initial' || v === '0 1 auto') return 'flex-initial';
        if (v === 'none' || v === '0 0 auto') return 'flex-none';
        return `flex-[${customVal(v)}]`;
    },
    'flex-grow':   (v) => v === '1' ? 'grow' : v === '0' ? 'grow-0' : `grow-[${v}]`,
    'flex-shrink': (v) => v === '1' ? 'shrink' : v === '0' ? 'shrink-0' : `shrink-[${v}]`,
    'flex-basis':  (v) => convertSize(v, 'basis'),
    order:         (v) => ORDER_MAP[v] ?? `order-[${v}]`,

    // Grid
    'grid-template-columns': (v) => {
        const normalized = v.replace(/\s/g, '');
        return GRID_COLS_MAP[normalized] ?? `grid-cols-[${customVal(v)}]`;
    },
    'grid-template-rows': (v) => {
        const normalized = v.replace(/\s/g, '');
        return GRID_ROWS_MAP[normalized] ?? `grid-rows-[${customVal(v)}]`;
    },
    'grid-column':       (v) => v === 'auto' ? 'col-auto' : `col-[${customVal(v)}]`,
    'grid-row':          (v) => v === 'auto' ? 'row-auto' : `row-[${customVal(v)}]`,
    'grid-column-start': (v) => v === 'auto' ? 'col-start-auto' : `col-start-[${v}]`,
    'grid-column-end':   (v) => v === 'auto' ? 'col-end-auto' : `col-end-[${v}]`,
    'grid-row-start':    (v) => v === 'auto' ? 'row-start-auto' : `row-start-[${v}]`,
    'grid-row-end':      (v) => v === 'auto' ? 'row-end-auto' : `row-end-[${v}]`,
    'grid-auto-columns': (v) => {
        const m: Record<string, string> = { auto: 'auto-cols-auto', 'min-content': 'auto-cols-min', 'max-content': 'auto-cols-max', 'minmax(0,1fr)': 'auto-cols-fr' };
        return m[v.replace(/\s/g, '')] ?? `auto-cols-[${customVal(v)}]`;
    },
    'grid-auto-rows': (v) => {
        const m: Record<string, string> = { auto: 'auto-rows-auto', 'min-content': 'auto-rows-min', 'max-content': 'auto-rows-max', 'minmax(0,1fr)': 'auto-rows-fr' };
        return m[v.replace(/\s/g, '')] ?? `auto-rows-[${customVal(v)}]`;
    },

    // Transition
    transition: (v) => {
        if (v === 'none') return 'transition-none';
        if (v === 'all') return 'transition-all';
        return 'transition';
    },
    'transition-duration': (v) => TRANSITION_DURATION_MAP[v] ?? `duration-[${v}]`,
    'transition-delay':    (v) => TRANSITION_DELAY_MAP[v] ?? `delay-[${v}]`,

    // Transform
    transform: (v) => {
        if (v === 'none') return 'transform-none';
        return `[transform:${customVal(v)}]`;
    },
    'transform-origin': (v) => {
        const m: Record<string, string> = { center: 'origin-center', top: 'origin-top', 'top right': 'origin-top-right', right: 'origin-right', 'bottom right': 'origin-bottom-right', bottom: 'origin-bottom', 'bottom left': 'origin-bottom-left', left: 'origin-left', 'top left': 'origin-top-left' };
        return m[v] ?? `origin-[${customVal(v)}]`;
    },

    // Filter / Backdrop
    filter:          (v) => v === 'none' ? 'filter-none' : `[filter:${customVal(v)}]`,
    'backdrop-filter':(v) => v === 'none' ? 'backdrop-filter-none' : `[backdrop-filter:${customVal(v)}]`,

    // Object position
    'object-position': (v) => {
        const m: Record<string, string> = { center: 'object-center', top: 'object-top', bottom: 'object-bottom', left: 'object-left', right: 'object-right', 'left top': 'object-left-top', 'left bottom': 'object-left-bottom', 'right top': 'object-right-top', 'right bottom': 'object-right-bottom' };
        return m[v] ?? `object-[${customVal(v)}]`;
    },

    // Ring (useful for focus styles)
    'ring-width': (v) => {
        const m: Record<string, string> = { '0px': 'ring-0', '1px': 'ring-1', '2px': 'ring-2', '4px': 'ring-4', '8px': 'ring-8', '3px': 'ring' };
        return m[v] ?? `ring-[${v}]`;
    },
    'ring-color':  (v) => resolveColor(v, 'ring'),
    'ring-offset-width': (v) => {
        const m: Record<string, string> = { '0px': 'ring-offset-0', '1px': 'ring-offset-1', '2px': 'ring-offset-2', '4px': 'ring-offset-4', '8px': 'ring-offset-8' };
        return m[v] ?? `ring-offset-[${v}]`;
    },
    'ring-offset-color': (v) => resolveColor(v, 'ring-offset'),

    // Columns
    columns: (v) => {
        const m: Record<string, string> = { '1': 'columns-1', '2': 'columns-2', '3': 'columns-3', '4': 'columns-4', '5': 'columns-5', '6': 'columns-6', '7': 'columns-7', '8': 'columns-8', '9': 'columns-9', '10': 'columns-10', '11': 'columns-11', '12': 'columns-12', auto: 'columns-auto', '16rem': 'columns-xs', '20rem': 'columns-sm', '24rem': 'columns-md', '28rem': 'columns-lg', '32rem': 'columns-xl', '36rem': 'columns-2xl' };
        return m[v] ?? `columns-[${customVal(v)}]`;
    },

    // Scroll
    'scroll-margin':  (v) => convertSpacing(v, 'scroll-m'),
    'scroll-padding': (v) => convertSpacing(v, 'scroll-p'),

    // Accent / Caret
    'accent-color': (v) => v === 'auto' ? 'accent-auto' : resolveColor(v, 'accent'),
    'caret-color':  (v) => v === 'auto' ? 'caret-auto' : resolveColor(v, 'caret'),

    // Will change
    'will-change': (v) => {
        const m: Record<string, string> = { auto: 'will-change-auto', scroll: 'will-change-scroll', contents: 'will-change-contents', transform: 'will-change-transform' };
        return m[v] ?? `will-change-[${customVal(v)}]`;
    },

    // Content
    content: (v) => v === 'none' ? 'content-none' : `content-[${customVal(v)}]`,

    // Border spacing (table)
    'border-spacing': (v) => convertSpacing(v, 'border-spacing'),
};

// ============================================================================
// Main export
// ============================================================================

/**
 * Convert a single CSS property + value to a Tailwind class string.
 * Returns empty string if no conversion is possible.
 */
export function convertStyleToTailwind(property: string, value: string): string {
    if (!property || !value) return '';
    const val = value.toString().trim();
    if (!val) return '';

    // Normalize property to kebab-case
    const prop = property.includes('-') ? property : camelToKebab(property);

    // 1. Try direct map (value → class)
    const directMap = DIRECT_MAPS[prop];
    if (directMap) {
        const cls = directMap[val] ?? directMap[val.toLowerCase()];
        if (cls) return cls;
    }

    // 2. Try function handler
    const handler = fnHandlers[prop];
    if (handler) {
        return handler(val);
    }

    // 3. No mapping found — return empty (caller decides fallback)
    return '';
}
