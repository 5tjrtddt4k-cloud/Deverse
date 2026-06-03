export interface FontOption {
    family: string;
    category: 'sans' | 'serif' | 'mono' | 'display';
    weights: string;       // semicolon-separated, e.g. "400;500;600"
    cssStack: string;      // full CSS font-family value
    googleParam: string;   // URL-encoded family+weights for Google Fonts API
}

export const FONT_OPTIONS: FontOption[] = [
    // ── Sans-serif ───────────────────────────────────────────────────
    {
        family: 'Inter',
        category: 'sans',
        weights: '400;500;600',
        cssStack: "'Inter', sans-serif",
        googleParam: 'Inter:wght@400;500;600',
    },
    {
        family: 'Roboto',
        category: 'sans',
        weights: '400;500;700',
        cssStack: "'Roboto', sans-serif",
        googleParam: 'Roboto:wght@400;500;700',
    },
    {
        family: 'Open Sans',
        category: 'sans',
        weights: '400;500;600',
        cssStack: "'Open Sans', sans-serif",
        googleParam: 'Open+Sans:wght@400;500;600',
    },
    {
        family: 'Lato',
        category: 'sans',
        weights: '400;700',
        cssStack: "'Lato', sans-serif",
        googleParam: 'Lato:wght@400;700',
    },
    {
        family: 'Poppins',
        category: 'sans',
        weights: '400;500;600',
        cssStack: "'Poppins', sans-serif",
        googleParam: 'Poppins:wght@400;500;600',
    },
    {
        family: 'DM Sans',
        category: 'sans',
        weights: '400;500;600',
        cssStack: "'DM Sans', sans-serif",
        googleParam: 'DM+Sans:wght@400;500;600',
    },
    {
        family: 'Plus Jakarta Sans',
        category: 'sans',
        weights: '400;500;600',
        cssStack: "'Plus Jakarta Sans', sans-serif",
        googleParam: 'Plus+Jakarta+Sans:wght@400;500;600',
    },
    {
        family: 'Nunito',
        category: 'sans',
        weights: '400;500;600',
        cssStack: "'Nunito', sans-serif",
        googleParam: 'Nunito:wght@400;500;600',
    },
    {
        family: 'Figtree',
        category: 'sans',
        weights: '400;500;600',
        cssStack: "'Figtree', sans-serif",
        googleParam: 'Figtree:wght@400;500;600',
    },
    {
        family: 'Outfit',
        category: 'sans',
        weights: '400;500;600',
        cssStack: "'Outfit', sans-serif",
        googleParam: 'Outfit:wght@400;500;600',
    },
    {
        family: 'Space Grotesk',
        category: 'sans',
        weights: '400;500;600',
        cssStack: "'Space Grotesk', sans-serif",
        googleParam: 'Space+Grotesk:wght@400;500;600',
    },

    // ── Serif ─────────────────────────────────────────────────────────
    {
        family: 'Playfair Display',
        category: 'serif',
        weights: '400;500;600',
        cssStack: "'Playfair Display', serif",
        googleParam: 'Playfair+Display:wght@400;500;600',
    },
    {
        family: 'Merriweather',
        category: 'serif',
        weights: '400;700',
        cssStack: "'Merriweather', serif",
        googleParam: 'Merriweather:wght@400;700',
    },
    {
        family: 'Lora',
        category: 'serif',
        weights: '400;500;600',
        cssStack: "'Lora', serif",
        googleParam: 'Lora:wght@400;500;600',
    },
    {
        family: 'DM Serif Display',
        category: 'serif',
        weights: '400',
        cssStack: "'DM Serif Display', serif",
        googleParam: 'DM+Serif+Display:wght@400',
    },
    {
        family: 'Fraunces',
        category: 'serif',
        weights: '400;500;600',
        cssStack: "'Fraunces', serif",
        googleParam: 'Fraunces:wght@400;500;600',
    },

    // ── Monospace ─────────────────────────────────────────────────────
    {
        family: 'JetBrains Mono',
        category: 'mono',
        weights: '400;500',
        cssStack: "'JetBrains Mono', monospace",
        googleParam: 'JetBrains+Mono:wght@400;500',
    },
    {
        family: 'Fira Code',
        category: 'mono',
        weights: '400;500',
        cssStack: "'Fira Code', monospace",
        googleParam: 'Fira+Code:wght@400;500',
    },
    {
        family: 'Source Code Pro',
        category: 'mono',
        weights: '400;500',
        cssStack: "'Source Code Pro', monospace",
        googleParam: 'Source+Code+Pro:wght@400;500',
    },
    {
        family: 'Geist Mono',
        category: 'mono',
        weights: '400;500',
        cssStack: "'Geist Mono', monospace",
        googleParam: 'Geist+Mono:wght@400;500',
    },

    // ── Display ───────────────────────────────────────────────────────
    {
        family: 'Syne',
        category: 'display',
        weights: '400;600;700',
        cssStack: "'Syne', sans-serif",
        googleParam: 'Syne:wght@400;600;700',
    },
    {
        family: 'Unbounded',
        category: 'display',
        weights: '400;600;700',
        cssStack: "'Unbounded', sans-serif",
        googleParam: 'Unbounded:wght@400;600;700',
    },
    {
        family: 'Raleway',
        category: 'display',
        weights: '400;500;600',
        cssStack: "'Raleway', sans-serif",
        googleParam: 'Raleway:wght@400;500;600',
    },
    {
        family: 'Josefin Sans',
        category: 'display',
        weights: '400;600',
        cssStack: "'Josefin Sans', sans-serif",
        googleParam: 'Josefin+Sans:wght@400;600',
    },
    {
        family: 'Bebas Neue',
        category: 'display',
        weights: '400',
        cssStack: "'Bebas Neue', sans-serif",
        googleParam: 'Bebas+Neue:wght@400',
    },
];

export const CATEGORY_LABELS: Record<FontOption['category'], string> = {
    sans: 'Sans-serif',
    serif: 'Serif',
    mono: 'Monospace',
    display: 'Display',
};

export const CATEGORY_ORDER: FontOption['category'][] = ['sans', 'serif', 'mono', 'display'];

/** Single combined Google Fonts URL — loads all 25 fonts for previews */
export const FONTS_PRELOAD_URL =
    `https://fonts.googleapis.com/css2?${FONT_OPTIONS.map(f => `family=${f.googleParam}`).join('&')}&display=swap`;

/** Build a Google Fonts @import URL for a single font family (by name) */
export function buildGoogleFontImportUrl(fontFamily: string, weights = '400;500;600'): string {
    const param = fontFamily.trim().replace(/\s+/g, '+');
    return `https://fonts.googleapis.com/css2?family=${param}:wght@${weights}&display=swap`;
}

/** Build a CSS font-family stack from a font name + category fallback */
export function buildCssStack(fontFamily: string, category: FontOption['category'] = 'sans'): string {
    const fallbacks: Record<FontOption['category'], string> = {
        sans: 'sans-serif',
        serif: 'serif',
        mono: 'monospace',
        display: 'sans-serif',
    };
    return `'${fontFamily}', ${fallbacks[category]}`;
}

/** Extract the primary font family name from a CSS font-family value */
export function extractFontFamily(cssValue: string): string {
    const quoted = cssValue.match(/['"]([^'"]+)['"]/);
    if (quoted) return quoted[1];
    return cssValue.split(',')[0].trim();
}

/** Find a FontOption by its family name */
export function findFontOption(cssValue: string): FontOption | undefined {
    const family = extractFontFamily(cssValue);
    return FONT_OPTIONS.find(f => f.family.toLowerCase() === family.toLowerCase());
}
