'use client';

import { useState } from 'react';
import type { ThemePreset } from '@/data/themes';

interface ThemePreviewPanelProps {
    theme: ThemePreset;
}

/* ── Scoped style helper ─────────────────────────────────────────────────── */
function useThemeVars(theme: ThemePreset, mode: 'light' | 'dark') {
    const v = theme.cssVariables[mode];
    return {
        bg: v['--background'],
        fg: v['--foreground'],
        pri: v['--primary'],
        priFg: v['--primary-foreground'],
        sec: v['--secondary'],
        secFg: v['--secondary-foreground'],
        card: v['--card'],
        cardFg: v['--card-foreground'],
        muted: v['--muted'],
        mutedFg: v['--muted-foreground'],
        accent: v['--accent'],
        accentFg: v['--accent-foreground'],
        border: v['--border'],
        destructive: v['--destructive'],
    };
}

/* ── Stat Card with mini line chart ──────────────────────────────────────── */
function StatCard({ label, value, sub, color, c }: {
    label: string; value: string; sub: string; color: string;
    c: ReturnType<typeof useThemeVars>;
}) {
    // Generate a simple SVG sparkline
    const points = [40, 35, 50, 45, 60, 55, 70, 65, 80, 75, 85];
    const svgPath = points.map((y, i) => {
        const x = (i / (points.length - 1)) * 100;
        const yNorm = 100 - y;
        return `${i === 0 ? 'M' : 'L'} ${x} ${yNorm}`;
    }).join(' ');

    return (
        <div
            className="rounded-lg p-4"
            style={{ backgroundColor: c.card, border: `1px solid ${c.border}` }}
        >
            <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-medium" style={{ color: c.mutedFg }}>{label}</span>
                <span className="text-[10px] font-medium" style={{ color: c.mutedFg }}>View More</span>
            </div>
            <div className="text-[22px] font-bold tracking-tight" style={{ color: c.fg }}>{value}</div>
            <div className="text-[11px] mt-0.5 mb-3" style={{ color: c.mutedFg }}>{sub}</div>
            <svg viewBox="0 0 100 100" className="w-full h-14" preserveAspectRatio="none">
                <defs>
                    <linearGradient id={`grad-${label}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={color} stopOpacity="0.15" />
                        <stop offset="100%" stopColor={color} stopOpacity="0" />
                    </linearGradient>
                </defs>
                <path d={`${svgPath} L 100 100 L 0 100 Z`} fill={`url(#grad-${label})`} />
                <path d={svgPath} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
                {points.map((y, i) => (
                    <circle
                        key={i}
                        cx={(i / (points.length - 1)) * 100}
                        cy={100 - y}
                        r="2"
                        fill={c.card}
                        stroke={color}
                        strokeWidth="1.5"
                        vectorEffect="non-scaling-stroke"
                    />
                ))}
            </svg>
        </div>
    );
}

/* ── Subscriptions stat (different sparkline shape) ──────────────────────── */
function StatCard2({ label, value, sub, color, c }: {
    label: string; value: string; sub: string; color: string;
    c: ReturnType<typeof useThemeVars>;
}) {
    const points = [20, 25, 22, 35, 30, 45, 55, 50, 65, 70, 80];
    const svgPath = points.map((y, i) => {
        const x = (i / (points.length - 1)) * 100;
        return `${i === 0 ? 'M' : 'L'} ${x} ${100 - y}`;
    }).join(' ');

    return (
        <div
            className="rounded-lg p-4"
            style={{ backgroundColor: c.card, border: `1px solid ${c.border}` }}
        >
            <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-medium" style={{ color: c.mutedFg }}>{label}</span>
                <span className="text-[10px] font-medium" style={{ color: c.mutedFg }}>View More</span>
            </div>
            <div className="text-[22px] font-bold tracking-tight" style={{ color: c.fg }}>{value}</div>
            <div className="text-[11px] mt-0.5 mb-3" style={{ color: c.mutedFg }}>{sub}</div>
            <svg viewBox="0 0 100 100" className="w-full h-14" preserveAspectRatio="none">
                <defs>
                    <linearGradient id={`grad2-${label}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={color} stopOpacity="0.12" />
                        <stop offset="100%" stopColor={color} stopOpacity="0" />
                    </linearGradient>
                </defs>
                <path d={`${svgPath} L 100 100 L 0 100 Z`} fill={`url(#grad2-${label})`} />
                <path d={svgPath} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
        </div>
    );
}

/* ── Calendar widget ─────────────────────────────────────────────────────── */
function CalendarWidget({ c }: { c: ReturnType<typeof useThemeVars> }) {
    const days = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
    const dates = [
        [null, null, 1, 2, 3, 4, 5],
        [6, 7, 8, 9, 10, 11, 12],
        [13, 14, 15, 16, 17, 18, 19],
        [20, 21, 22, 23, 24, 25, 26],
        [27, 28, 29, 30, 31, null, null],
    ];
    const today = 14;
    const rangeStart = 8;
    const rangeEnd = 12;

    return (
        <div
            className="rounded-lg p-4"
            style={{ backgroundColor: c.card, border: `1px solid ${c.border}` }}
        >
            <div className="flex items-center justify-between mb-3">
                <span className="text-[10px]" style={{ color: c.mutedFg }}>‹</span>
                <span className="text-[12px] font-semibold" style={{ color: c.fg }}>March 2026</span>
                <span className="text-[10px]" style={{ color: c.mutedFg }}>›</span>
            </div>
            <div className="grid grid-cols-7 gap-0.5 mb-1">
                {days.map((d) => (
                    <div key={d} className="text-center text-[9px] font-medium py-1" style={{ color: c.mutedFg }}>
                        {d}
                    </div>
                ))}
            </div>
            <div className="grid grid-cols-7 gap-0.5">
                {dates.flat().map((date, i) => {
                    if (date === null) return <div key={i} />;
                    const isToday = date === today;
                    const inRange = date >= rangeStart && date <= rangeEnd;
                    return (
                        <div
                            key={i}
                            className="text-center text-[10px] py-1 rounded-md"
                            style={{
                                backgroundColor: isToday ? c.pri : inRange ? c.muted : 'transparent',
                                color: isToday ? c.priFg : inRange ? c.fg : c.fg,
                                fontWeight: isToday ? 600 : 400,
                                opacity: date ? 1 : 0.3,
                            }}
                        >
                            {date}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

/* ── Goal / progress card ────────────────────────────────────────────────── */
function GoalCard({ c }: { c: ReturnType<typeof useThemeVars> }) {
    const bars = [60, 75, 45, 85, 55, 90, 70, 80, 65, 50, 95, 72];
    return (
        <div
            className="rounded-lg p-4"
            style={{ backgroundColor: c.card, border: `1px solid ${c.border}` }}
        >
            <div className="text-[12px] font-semibold mb-0.5" style={{ color: c.fg }}>Move Goal</div>
            <div className="text-[10px] mb-3" style={{ color: c.mutedFg }}>Set your daily activity goal.</div>

            <div className="flex items-center justify-center gap-3 mb-3">
                <button
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[14px]"
                    style={{ border: `1px solid ${c.border}`, color: c.mutedFg }}
                >
                    −
                </button>
                <div className="text-center">
                    <div className="text-[28px] font-bold tracking-tighter leading-none" style={{ color: c.fg }}>350</div>
                    <div className="text-[8px] font-semibold tracking-[0.15em] mt-0.5" style={{ color: c.mutedFg }}>
                        CALORIES/DAY
                    </div>
                </div>
                <button
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[14px]"
                    style={{ border: `1px solid ${c.border}`, color: c.mutedFg }}
                >
                    +
                </button>
            </div>

            <div className="flex items-end gap-[3px] h-10 mb-3">
                {bars.map((h, i) => (
                    <div
                        key={i}
                        className="flex-1 rounded-sm"
                        style={{
                            height: `${h}%`,
                            backgroundColor: c.pri,
                            opacity: i === bars.length - 3 ? 1 : 0.4 + (h / 100) * 0.6,
                        }}
                    />
                ))}
            </div>

            <button
                className="w-full py-1.5 rounded-md text-[11px] font-medium"
                style={{ backgroundColor: c.pri, color: c.priFg }}
            >
                Set Goal
            </button>
        </div>
    );
}

/* ── Sign-up form card ───────────────────────────────────────────────────── */
function FormCard({ c }: { c: ReturnType<typeof useThemeVars> }) {
    return (
        <div
            className="rounded-lg p-4"
            style={{ backgroundColor: c.card, border: `1px solid ${c.border}` }}
        >
            <div className="text-[13px] font-semibold mb-0.5" style={{ color: c.fg }}>Create an account</div>
            <div className="text-[10px] mb-3" style={{ color: c.mutedFg }}>Enter your email to get started</div>

            <div className="flex gap-2 mb-3">
                <button
                    className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-[10px] font-medium"
                    style={{ border: `1px solid ${c.border}`, color: c.fg, backgroundColor: 'transparent' }}
                >
                    <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/></svg>
                    GitHub
                </button>
                <button
                    className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-[10px] font-medium"
                    style={{ border: `1px solid ${c.border}`, color: c.fg, backgroundColor: 'transparent' }}
                >
                    <svg className="w-3 h-3" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                    Google
                </button>
            </div>

            <div className="flex items-center gap-2 mb-3">
                <div className="flex-1 h-px" style={{ backgroundColor: c.border }} />
                <span className="text-[9px]" style={{ color: c.mutedFg }}>Or continue with</span>
                <div className="flex-1 h-px" style={{ backgroundColor: c.border }} />
            </div>

            <div className="space-y-2 mb-3">
                <div>
                    <label className="text-[10px] font-medium mb-1 block" style={{ color: c.fg }}>Email</label>
                    <div
                        className="w-full px-2.5 py-1.5 rounded-md text-[10px]"
                        style={{ backgroundColor: c.bg, border: `1px solid ${c.border}`, color: c.mutedFg }}
                    >
                        m@example.com
                    </div>
                </div>
                <div>
                    <label className="text-[10px] font-medium mb-1 block" style={{ color: c.fg }}>Password</label>
                    <div
                        className="w-full px-2.5 py-1.5 rounded-md text-[10px]"
                        style={{ backgroundColor: c.bg, border: `1px solid ${c.border}`, color: c.mutedFg }}
                    >
                        ••••••••
                    </div>
                </div>
            </div>

            <button
                className="w-full py-1.5 rounded-md text-[10px] font-medium"
                style={{ backgroundColor: c.pri, color: c.priFg }}
            >
                Create account
            </button>
        </div>
    );
}

/* ── Upgrade / pricing card ──────────────────────────────────────────────── */
function UpgradeCard({ c }: { c: ReturnType<typeof useThemeVars> }) {
    return (
        <div
            className="rounded-lg p-4"
            style={{ backgroundColor: c.card, border: `1px solid ${c.border}` }}
        >
            <div className="text-[13px] font-semibold mb-0.5" style={{ color: c.fg }}>Upgrade your Subscription</div>
            <div className="text-[10px] mb-4" style={{ color: c.mutedFg }}>
                You are currently on the free plan. Upgrade to get access to all features.
            </div>

            <div className="grid grid-cols-2 gap-2 mb-3">
                <div>
                    <label className="text-[10px] font-medium mb-1 block" style={{ color: c.fg }}>Name</label>
                    <div
                        className="px-2.5 py-1.5 rounded-md text-[10px]"
                        style={{ backgroundColor: c.bg, border: `1px solid ${c.border}`, color: c.mutedFg }}
                    >
                        Max Leiter
                    </div>
                </div>
                <div>
                    <label className="text-[10px] font-medium mb-1 block" style={{ color: c.fg }}>Email</label>
                    <div
                        className="px-2.5 py-1.5 rounded-md text-[10px]"
                        style={{ backgroundColor: c.bg, border: `1px solid ${c.border}`, color: c.mutedFg }}
                    >
                        mail@acme.com
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-4">
                <div>
                    <label className="text-[10px] font-medium mb-1 block" style={{ color: c.fg }}>Card Number</label>
                    <div
                        className="px-2.5 py-1.5 rounded-md text-[10px]"
                        style={{ backgroundColor: c.bg, border: `1px solid ${c.border}`, color: c.mutedFg }}
                    >
                        1234 1234
                    </div>
                </div>
                <div>
                    <label className="text-[10px] font-medium mb-1 block" style={{ color: c.fg }}>Expiry</label>
                    <div
                        className="px-2.5 py-1.5 rounded-md text-[10px]"
                        style={{ backgroundColor: c.bg, border: `1px solid ${c.border}`, color: c.mutedFg }}
                    >
                        MM/YY
                    </div>
                </div>
                <div>
                    <label className="text-[10px] font-medium mb-1 block" style={{ color: c.fg }}>CVC</label>
                    <div
                        className="px-2.5 py-1.5 rounded-md text-[10px]"
                        style={{ backgroundColor: c.bg, border: `1px solid ${c.border}`, color: c.mutedFg }}
                    >
                        CVC
                    </div>
                </div>
            </div>

            <button
                className="w-full py-1.5 rounded-md text-[10px] font-medium"
                style={{ backgroundColor: c.pri, color: c.priFg }}
            >
                Upgrade Plan
            </button>
        </div>
    );
}

/* ── Exercise / area chart card ──────────────────────────────────────────── */
function ExerciseCard({ c }: { c: ReturnType<typeof useThemeVars> }) {
    const data1 = [35, 65, 80, 70, 55, 40, 50]; // main line
    const data2 = [25, 30, 35, 55, 45, 50, 55]; // secondary line
    const xLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    const toPath = (d: number[]) =>
        d.map((y, i) => `${i === 0 ? 'M' : 'L'} ${(i / (d.length - 1)) * 100} ${100 - y}`).join(' ');

    return (
        <div
            className="rounded-lg p-4"
            style={{ backgroundColor: c.card, border: `1px solid ${c.border}` }}
        >
            <div className="text-[12px] font-semibold mb-0.5" style={{ color: c.fg }}>Exercise Minutes</div>
            <div className="text-[10px] mb-3" style={{ color: c.mutedFg }}>
                Your exercise minutes are ahead of where you normally are.
            </div>

            <svg viewBox="0 0 100 100" className="w-full h-20" preserveAspectRatio="none">
                <defs>
                    <linearGradient id="exGrad1" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={c.pri} stopOpacity="0.12" />
                        <stop offset="100%" stopColor={c.pri} stopOpacity="0" />
                    </linearGradient>
                </defs>
                <path d={`${toPath(data1)} L 100 100 L 0 100 Z`} fill="url(#exGrad1)" />
                <path d={toPath(data1)} fill="none" stroke={c.pri} strokeWidth="2" vectorEffect="non-scaling-stroke" />
                <path d={toPath(data2)} fill="none" stroke={c.mutedFg} strokeWidth="1.5" strokeDasharray="3 2" vectorEffect="non-scaling-stroke" opacity="0.5" />
                {data1.map((y, i) => (
                    <circle
                        key={i}
                        cx={(i / (data1.length - 1)) * 100}
                        cy={100 - y}
                        r="2"
                        fill={c.card}
                        stroke={c.pri}
                        strokeWidth="1.5"
                        vectorEffect="non-scaling-stroke"
                    />
                ))}
            </svg>

            <div className="flex justify-between mt-1">
                {xLabels.map((l) => (
                    <span key={l} className="text-[8px]" style={{ color: c.mutedFg }}>{l}</span>
                ))}
            </div>
        </div>
    );
}

/* ── Main preview panel ──────────────────────────────────────────────────── */
export default function ThemePreviewPanel({ theme }: ThemePreviewPanelProps) {
    const [mode, setMode] = useState<'light' | 'dark'>(theme.darkMode ? 'light' : 'light');
    const c = useThemeVars(theme, mode);

    return (
        <div className="flex flex-col h-full">
            {/* Panel header */}
            <div className="h-8 flex-shrink-0 flex items-center gap-2 px-5 border-b border-[#161616] bg-[#0d0d0d]">
                <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: c.pri }} />
                <span className="text-[11px] text-[#555] select-none font-medium">theme-preview</span>
                <span className="text-[9px] text-[#2a2a2a] bg-[#111] px-1.5 py-0.5 rounded font-mono tracking-wide">
                    {theme.name}
                </span>

                {/* Light / Dark toggle */}
                <div className="ml-auto flex items-center rounded-full bg-[#0a0a0a] border border-[#1e1e1e] p-[1px]">
                    <button
                        onClick={() => setMode('light')}
                        className={`px-2 py-[2px] rounded-full text-[9px] font-medium transition-all ${
                            mode === 'light'
                                ? 'bg-[#1e1e1e] text-amber-400/90'
                                : 'text-[#333] hover:text-[#555]'
                        }`}
                    >
                        Light
                    </button>
                    <button
                        onClick={() => setMode('dark')}
                        className={`px-2 py-[2px] rounded-full text-[9px] font-medium transition-all ${
                            mode === 'dark'
                                ? 'bg-[#1e1e1e] text-blue-400/80'
                                : 'text-[#333] hover:text-[#555]'
                        }`}
                    >
                        Dark
                    </button>
                </div>
            </div>

            {/* Preview content — scrollable, theme background */}
            <div
                className="flex-1 overflow-y-auto p-4 transition-colors duration-300"
                style={{ backgroundColor: c.bg }}
            >
                {/* Top row: 3 cards */}
                <div className="grid grid-cols-3 gap-3 mb-3">
                    <StatCard
                        label="Total Revenue"
                        value="$15,231.89"
                        sub="+20.1% from last month"
                        color={c.pri}
                        c={c}
                    />
                    <StatCard2
                        label="Subscriptions"
                        value="+2,350"
                        sub="+180.1% from last month"
                        color={c.accent}
                        c={c}
                    />
                    <CalendarWidget c={c} />
                </div>

                {/* Middle row: goal + form */}
                <div className="grid grid-cols-3 gap-3 mb-3">
                    <UpgradeCard c={c} />
                    <FormCard c={c} />
                    <GoalCard c={c} />
                </div>

                {/* Bottom: exercise chart full width */}
                <ExerciseCard c={c} />

                {/* Button specimens */}
                <div className="mt-3 rounded-lg p-4" style={{ backgroundColor: c.card, border: `1px solid ${c.border}` }}>
                    <div className="text-[10px] font-medium mb-2.5" style={{ color: c.mutedFg }}>Button Variants</div>
                    <div className="flex flex-wrap gap-2">
                        <button className="px-3 py-1.5 rounded-md text-[10px] font-medium" style={{ backgroundColor: c.pri, color: c.priFg }}>
                            Primary
                        </button>
                        <button className="px-3 py-1.5 rounded-md text-[10px] font-medium" style={{ backgroundColor: c.sec, color: c.secFg }}>
                            Secondary
                        </button>
                        <button className="px-3 py-1.5 rounded-md text-[10px] font-medium" style={{ border: `1px solid ${c.border}`, color: c.fg, backgroundColor: 'transparent' }}>
                            Outline
                        </button>
                        <button className="px-3 py-1.5 rounded-md text-[10px] font-medium" style={{ backgroundColor: c.destructive, color: '#fff' }}>
                            Destructive
                        </button>
                        <button className="px-3 py-1.5 rounded-md text-[10px] font-medium" style={{ color: c.pri, backgroundColor: 'transparent', textDecoration: 'underline', textUnderlineOffset: '2px' }}>
                            Link
                        </button>
                        <button className="px-3 py-1.5 rounded-md text-[10px] font-medium" style={{ color: c.mutedFg, backgroundColor: 'transparent' }}>
                            Ghost
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
