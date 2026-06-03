'use client';

import { useState } from 'react';
import { THEMES, type ThemePreset } from '@/data/themes';

interface ThemePickerProps {
    selectedThemeId: string;
    onSelect: (themeId: string) => void;
    onPreview?: () => void;
    disabled?: boolean;
    hasCustomizations?: boolean;
}

/* ── Miniature website mockup ─────────────────────────────────────────────── */
function SiteMockup({ theme, mode }: { theme: ThemePreset; mode: 'light' | 'dark' }) {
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

    return (
        <div
            className="w-full aspect-[4/3] overflow-hidden"
            style={{ backgroundColor: bg, color: fg }}
        >
            {/* Nav bar */}
            <div
                className="flex items-center justify-between px-[6px] py-[3px]"
                style={{ borderBottom: `0.5px solid ${border}` }}
            >
                <div className="flex items-center gap-[3px]">
                    <div className="w-[5px] h-[5px] rounded-[1px]" style={{ backgroundColor: pri }} />
                    <div className="w-[14px] h-[2px] rounded-full opacity-50" style={{ backgroundColor: fg }} />
                </div>
                <div className="flex items-center gap-[3px]">
                    <div className="w-[10px] h-[1.5px] rounded-full opacity-25" style={{ backgroundColor: fg }} />
                    <div className="w-[10px] h-[1.5px] rounded-full opacity-25" style={{ backgroundColor: fg }} />
                    <div
                        className="h-[7px] w-[16px] rounded-[2px] flex items-center justify-center"
                        style={{ backgroundColor: pri }}
                    >
                        <div className="w-[8px] h-[1.5px] rounded-full" style={{ backgroundColor: priFg, opacity: 0.85 }} />
                    </div>
                </div>
            </div>

            {/* Hero */}
            <div className="px-[6px] pt-[6px] pb-[4px]">
                <div className="w-[40px] h-[2.5px] rounded-full mb-[2px] opacity-80" style={{ backgroundColor: fg }} />
                <div className="w-[55px] h-[1.5px] rounded-full mb-[4px] opacity-25" style={{ backgroundColor: fg }} />
                <div className="flex gap-[3px]">
                    <div
                        className="h-[8px] w-[22px] rounded-[2px] flex items-center justify-center"
                        style={{ backgroundColor: pri }}
                    >
                        <div className="w-[10px] h-[1.5px] rounded-full" style={{ backgroundColor: priFg, opacity: 0.85 }} />
                    </div>
                    <div
                        className="h-[8px] w-[18px] rounded-[2px] flex items-center justify-center"
                        style={{ border: `0.5px solid ${border}` }}
                    >
                        <div className="w-[8px] h-[1.5px] rounded-full opacity-40" style={{ backgroundColor: fg }} />
                    </div>
                </div>
            </div>

            {/* Cards row */}
            <div className="flex gap-[3px] px-[6px] pt-[2px]">
                {[
                    { bg: card, accent: accent },
                    { bg: secondary, accent: pri },
                    { bg: muted, accent: border },
                ].map((c, i) => (
                    <div
                        key={i}
                        className="flex-1 rounded-[2px] overflow-hidden"
                        style={{ backgroundColor: c.bg, border: `0.5px solid ${border}` }}
                    >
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

/* ── Individual theme card ────────────────────────────────────────────────── */
function ThemeCard({
    theme,
    isSelected,
    onSelect,
    disabled,
}: {
    theme: ThemePreset;
    isSelected: boolean;
    onSelect: () => void;
    disabled?: boolean;
}) {
    const [previewMode, setPreviewMode] = useState<'light' | 'dark'>(
        theme.darkMode ? 'light' : 'light'
    );

    return (
        <div
            role="button"
            tabIndex={disabled ? -1 : 0}
            onClick={disabled ? undefined : onSelect}
            onKeyDown={disabled ? undefined : (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(); } }}
            aria-disabled={disabled}
            className={`
                group relative rounded-xl border text-left transition-all duration-200 overflow-hidden cursor-pointer
                ${isSelected
                    ? 'border-[#296AED]/60 bg-[#296AED]/[0.06]'
                    : 'border-[#1a1a1a] bg-[#0f0f0f] hover:border-[#252525] hover:bg-[#111]'
                }
                ${disabled ? 'opacity-50 cursor-not-allowed pointer-events-none' : ''}
            `}
        >
            {/* Selection indicator */}
            {isSelected && (
                <div className="absolute inset-0 rounded-xl ring-1 ring-[#296AED]/30 pointer-events-none z-10" />
            )}

            {/* Browser chrome + preview */}
            <div className="m-2 mb-0 rounded-t-[6px] overflow-hidden border border-b-0 border-[#1a1a1a] group-hover:border-[#222] transition-colors">
                {/* Fake browser dots */}
                <div className="flex items-center gap-[3px] px-[6px] py-[3px] bg-[#0c0c0c]" style={{ borderBottom: '0.5px solid #1a1a1a' }}>
                    <div className="w-[4px] h-[4px] rounded-full bg-[#ff5f57]/60" />
                    <div className="w-[4px] h-[4px] rounded-full bg-[#febc2e]/60" />
                    <div className="w-[4px] h-[4px] rounded-full bg-[#28c840]/60" />
                    <div className="ml-[6px] flex-1 h-[6px] rounded-[3px] bg-[#141414]" />
                </div>
                <SiteMockup theme={theme} mode={previewMode} />
            </div>

            {/* Card footer */}
            <div className="px-3 pt-2 pb-2.5 flex items-end justify-between gap-2">
                <div className="min-w-0">
                    <div className={`text-[12px] font-semibold truncate leading-tight ${
                        isSelected ? 'text-white' : 'text-[#888] group-hover:text-[#bbb]'
                    } transition-colors`}>
                        {theme.name}
                    </div>
                    <div className="text-[10px] text-[#333] truncate mt-0.5 leading-tight">
                        {theme.fonts[0]}
                    </div>
                </div>
                {/* Light / Dark toggle pill */}
                <div
                    className="flex items-center shrink-0 rounded-full bg-[#0a0a0a] border border-[#1a1a1a] p-[1px]"
                    onClick={(e) => e.stopPropagation()}
                >
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setPreviewMode('light'); }}
                        className={`p-[3px] rounded-full transition-all duration-150 ${
                            previewMode === 'light'
                                ? 'bg-[#1e1e1e] text-amber-400/90'
                                : 'text-[#333] hover:text-[#555]'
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
                            previewMode === 'dark'
                                ? 'bg-[#1e1e1e] text-blue-400/80'
                                : 'text-[#333] hover:text-[#555]'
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

/* ── Main ThemePicker ─────────────────────────────────────────────────────── */
export default function ThemePicker({ selectedThemeId, onSelect, onPreview, disabled, hasCustomizations }: ThemePickerProps) {
    const noThemeSelected = selectedThemeId === '';
    const selectedTheme = THEMES.find((t) => t.id === selectedThemeId);

    return (
        <div>
            <div className="flex items-center justify-between mb-4">
                <label className="text-[10px] font-semibold text-[#444] uppercase tracking-[0.12em]">
                    Starting Theme
                </label>
                {onPreview && (
                    <button
                        type="button"
                        onClick={onPreview}
                        disabled={disabled}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all bg-[#111] border border-[#222] text-[#555] hover:text-white hover:border-[#444] hover:bg-[#161616] disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                        <svg className="w-3 h-3" viewBox="0 0 20 20" fill="currentColor">
                            <path d="M15.98 1.804a1 1 0 00-1.96 0l-.24 1.192a1 1 0 01-.784.785l-1.192.238a1 1 0 000 1.962l1.192.238a1 1 0 01.785.785l.238 1.192a1 1 0 001.962 0l.238-1.192a1 1 0 01.785-.785l1.192-.238a1 1 0 000-1.962l-1.192-.238a1 1 0 01-.785-.785l-.238-1.192zM6.949 5.684a1 1 0 00-1.898 0l-.683 2.051a1 1 0 01-.633.633l-2.051.683a1 1 0 000 1.898l2.051.683a1 1 0 01.633.633l.683 2.051a1 1 0 001.898 0l.683-2.051a1 1 0 01.633-.633l2.051-.683a1 1 0 000-1.898l-2.051-.683a1 1 0 01-.633-.633L6.95 5.684zM13.949 13.684a1 1 0 00-1.898 0l-.184.551a1 1 0 01-.632.633l-.551.183a1 1 0 000 1.898l.551.183a1 1 0 01.633.633l.183.551a1 1 0 001.898 0l.184-.551a1 1 0 01.632-.633l.551-.183a1 1 0 000-1.898l-.551-.184a1 1 0 01-.633-.632l-.183-.551z" />
                        </svg>
                        Preview &amp; Customize
                    </button>
                )}
            </div>

            {/* Selected theme badge */}
            {selectedTheme && (
                <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-lg bg-[#111] border border-[#1e1e1e]">
                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: selectedTheme.cssVariables.dark['--primary'] }} />
                    <span className="text-[12px] text-white font-medium">{selectedTheme.name}</span>
                    <span className="text-[10px] text-[#444]">·</span>
                    <span className="text-[10px] text-[#444]">{selectedTheme.fonts[0]}</span>
                    <span className="text-[10px] text-[#444]">·</span>
                    <span className="text-[10px] text-[#444]">{selectedTheme.radiusLabel}</span>
                    {hasCustomizations && (
                        <span className="text-[8px] font-semibold text-purple-400 bg-purple-500/10 border border-purple-500/20 px-1.5 py-0.5 rounded uppercase tracking-wider">
                            Customized
                        </span>
                    )}
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onSelect(''); }}
                        className="ml-auto text-[10px] text-[#333] hover:text-[#888] transition-colors"
                    >
                        Clear
                    </button>
                </div>
            )}

            <div className="grid grid-cols-4 gap-2.5">
                {THEMES.map((theme) => (
                    <ThemeCard
                        key={theme.id}
                        theme={theme}
                        isSelected={selectedThemeId === theme.id}
                        onSelect={() => onSelect(theme.id)}
                        disabled={disabled}
                    />
                ))}

                {/* "No Theme" — AI decides */}
                <button
                    type="button"
                    onClick={() => onSelect('')}
                    disabled={disabled}
                    className={`
                        group relative rounded-xl border text-left transition-all duration-200 overflow-hidden
                        ${noThemeSelected
                            ? 'border-[#296AED]/60 bg-[#296AED]/[0.06]'
                            : 'border-[#1a1a1a] bg-[#0f0f0f] hover:border-[#252525] hover:bg-[#111]'
                        }
                        disabled:opacity-50 disabled:cursor-not-allowed
                    `}
                >
                    {noThemeSelected && (
                        <div className="absolute inset-0 rounded-xl ring-1 ring-[#296AED]/30 pointer-events-none z-10" />
                    )}

                    {/* Sparkle illustration */}
                    <div className="m-2 mb-0 rounded-t-[6px] overflow-hidden border border-b-0 border-[#1a1a1a] group-hover:border-[#222] transition-colors">
                        {/* Fake browser dots */}
                        <div className="flex items-center gap-[3px] px-[6px] py-[3px] bg-[#0c0c0c]" style={{ borderBottom: '0.5px solid #1a1a1a' }}>
                            <div className="w-[4px] h-[4px] rounded-full bg-[#333]" />
                            <div className="w-[4px] h-[4px] rounded-full bg-[#333]" />
                            <div className="w-[4px] h-[4px] rounded-full bg-[#333]" />
                            <div className="ml-[6px] flex-1 h-[6px] rounded-[3px] bg-[#141414]" />
                        </div>
                        <div className="w-full aspect-[4/3] bg-[#080808] flex flex-col items-center justify-center gap-1.5">
                            <div className="relative">
                                <svg className="w-5 h-5 text-[#2a2a2a] group-hover:text-[#444] transition-colors" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2">
                                    <path d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                                <svg className="w-3 h-3 text-[#222] absolute -top-1 -right-2.5 group-hover:text-[#3a3a3a] transition-colors" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2">
                                    <path d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                            </div>
                            <span className="text-[8px] text-[#2a2a2a] group-hover:text-[#444] transition-colors font-medium tracking-wide">
                                AI DECIDES
                            </span>
                        </div>
                    </div>

                    <div className="px-3 pt-2 pb-2.5">
                        <div className={`text-[12px] font-semibold leading-tight ${
                            noThemeSelected ? 'text-white' : 'text-[#888] group-hover:text-[#bbb]'
                        } transition-colors`}>
                            No Theme
                        </div>
                        <div className="text-[10px] text-[#333] mt-0.5 leading-tight">
                            AI generates design
                        </div>
                    </div>
                </button>
            </div>
        </div>
    );
}
