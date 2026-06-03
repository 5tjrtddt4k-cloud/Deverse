import React, { useState, useMemo, useEffect } from 'react';
import { twMerge } from 'tailwind-merge';

interface ClassManagerProps {
    value: string;
    onChange: (value: string) => void;
    currentWidth: number;
}

// Tailwind breakpoints
const BREAKPOINTS = [
    { prefix: 'sm', minWidth: 640 },
    { prefix: 'md', minWidth: 768 },
    { prefix: 'lg', minWidth: 1024 },
    { prefix: 'xl', minWidth: 1280 },
    { prefix: '2xl', minWidth: 1536 },
] as const;

type BreakpointPrefix = typeof BREAKPOINTS[number]['prefix'];

export const ClassManager = ({ value, onChange, currentWidth }: ClassManagerProps) => {
    const [mode, setMode] = useState<'smart' | 'raw'>('smart');
    const [isOtherExpanded, setIsOtherExpanded] = useState(false);
    const [newClassInput, setNewClassInput] = useState('');

    // Determine current active breakpoint prefix
    const currentBreakpoint = useMemo(() => {
        // Find the largest matching breakpoint
        for (let i = BREAKPOINTS.length - 1; i >= 0; i--) {
            if (currentWidth >= BREAKPOINTS[i].minWidth) {
                return BREAKPOINTS[i].prefix;
            }
        }
        return 'base';
    }, [currentWidth]);

    // Parse classes into categories
    const { responsiveClasses, baseClasses, otherClasses } = useMemo(() => {
        const classes = value.split(/\s+/).filter(Boolean);
        const responsive: string[] = [];
        const base: string[] = [];
        const other: string[] = [];

        classes.forEach(cls => {
            // Check for breakpoint prefixes
            const prefixMatch = cls.match(/^(sm|md|lg|xl|2xl):/);
            const prefix = prefixMatch ? prefixMatch[1] : 'base';

            if (prefix === 'base') {
                base.push(cls);
                return;
            }

            const clsBp = BREAKPOINTS.find(b => b.prefix === prefix);

            if (!clsBp) {
                base.push(cls); // Unknown prefix, treat as base
                return;
            }

            // If we are in 'base' mode (mobile), any breakpoint class is "other" (hidden/future)
            if (currentBreakpoint === 'base') {
                other.push(cls);
                return;
            }

            const currentBpIndex = BREAKPOINTS.findIndex(b => b.prefix === currentBreakpoint);
            const clsBpIndex = BREAKPOINTS.findIndex(b => b.prefix === prefix);

            if (clsBpIndex <= currentBpIndex) {
                responsive.push(cls);
            } else {
                other.push(cls);
            }
        });

        return { responsiveClasses: responsive, baseClasses: base, otherClasses: other };
    }, [value, currentBreakpoint]);

    // Handlers
    const handleRemoveClass = (clsToRemove: string) => {
        const newClasses = value.split(/\s+/).filter(c => c !== clsToRemove).join(' ');
        onChange(newClasses);
    };

    const handleAddClass = () => {
        if (!newClassInput.trim()) return;

        // Auto-prefix logic
        let classToAdd = newClassInput.trim();

        // If user didn't type a prefix, and we are in a breakpoint view, prepend it
        if (currentBreakpoint !== 'base' && !classToAdd.includes(':')) {
            classToAdd = `${currentBreakpoint}:${classToAdd}`;
        }

        const merged = twMerge(value, classToAdd);
        onChange(merged);
        setNewClassInput('');
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleAddClass();
        }
    };

    // Raw Mode Editor
    if (mode === 'raw') {
        return (
            <div className="flex flex-col gap-2">
                <div className="flex justify-between items-center">
                    <span className="text-[10px] uppercase text-[#666] font-bold tracking-wider">All Classes (Raw)</span>
                    <button
                        onClick={() => setMode('smart')}
                        className="text-[10px] text-blue-400 hover:text-blue-300"
                    >
                        Switch to Smart View
                    </button>
                </div>
                <textarea
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    className="w-full px-2 py-1.5 bg-[#1a1a1a] border border-[#2a2a2a] rounded text-blue-300 font-mono text-[11px] outline-none focus:border-blue-500/50 resize-y min-h-[80px]"
                    placeholder="e.g. flex items-center p-4..."
                    spellCheck={false}
                />
            </div>
        );
    }

    // Smart Mode Editor
    return (
        <div className="flex flex-col gap-3">
            {/* Header / Mode Switch */}
            <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                    <span className="text-[10px] uppercase text-[#888] font-bold tracking-wider">Attributes</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#2a2a2a] text-[#666] uppercase">
                        {currentBreakpoint === 'base' ? 'Mobile' : currentBreakpoint}
                    </span>
                </div>
                <button
                    onClick={() => setMode('raw')}
                    className="text-[10px] text-[#444] hover:text-[#666] transition-colors"
                >
                    Raw
                </button>
            </div>

            {/* Responsive Classes (Chips) - Only show if we are NOT in mobile view */}
            {currentBreakpoint !== 'base' && (
                <div className="flex flex-col gap-1">
                    <span className="text-[9px] text-[#555] font-medium uppercase tracking-wider ml-1">Responsive ({currentBreakpoint})</span>
                    <div className="flex flex-wrap gap-1.5 bg-[#111] p-2 rounded border border-[#222] min-h-[30px]">
                        {responsiveClasses.length === 0 && (
                            <span className="text-[10px] text-[#444] italic p-1">No responsive overrides</span>
                        )}
                        {responsiveClasses.map((cls, i) => (
                            <div
                                key={`${cls}-${i}`}
                                className="group flex items-center bg-[#222] hover:bg-[#2a2a2a] pl-2 pr-1 py-0.5 rounded text-[10px] font-mono text-blue-300 border border-transparent hover:border-[#333] transition-colors"
                            >
                                <span>{cls}</span>
                                <button
                                    onClick={() => handleRemoveClass(cls)}
                                    className="ml-1 w-4 h-4 flex items-center justify-center text-[#555] opacity-0 group-hover:opacity-100 hover:text-red-400 transition-all rounded-full"
                                >
                                    ×
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Base Classes (Chips) */}
            <div className="flex flex-col gap-1">
                <span className="text-[9px] text-[#555] font-medium uppercase tracking-wider ml-1">Base</span>
                <div className="flex flex-wrap gap-1.5 bg-[#111] p-2 rounded border border-[#222] min-h-[30px]">
                    {baseClasses.length === 0 && (
                        <span className="text-[10px] text-[#444] italic p-1">No base classes</span>
                    )}
                    {baseClasses.map((cls, i) => (
                        <div
                            key={`${cls}-${i}`}
                            className="group flex items-center bg-[#222] hover:bg-[#2a2a2a] pl-2 pr-1 py-0.5 rounded text-[10px] font-mono text-[#aaa] border border-transparent hover:border-[#333] transition-colors"
                        >
                            <span>{cls}</span>
                            <button
                                onClick={() => handleRemoveClass(cls)}
                                className="ml-1 w-4 h-4 flex items-center justify-center text-[#555] opacity-0 group-hover:opacity-100 hover:text-red-400 transition-all rounded-full"
                            >
                                ×
                            </button>
                        </div>
                    ))}
                </div>
            </div>

            {/* Quick Add Input */}
            <div className="relative mt-1">
                <input
                    type="text"
                    value={newClassInput}
                    onChange={(e) => setNewClassInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={`Add ${currentBreakpoint === 'base' ? '' : currentBreakpoint + ':'}class...`}
                    className="w-full px-2 py-1.5 bg-[#1a1a1a] border border-[#2a2a2a] rounded text-white text-[11px] outline-none focus:border-blue-500/50 pr-8"
                />
                <button
                    onClick={handleAddClass}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center text-[#666] hover:text-white"
                >
                    +
                </button>
            </div>


            {/* Other Breakpoints (Accordion) */}
            {otherClasses.length > 0 && (
                <div className="border-t border-[#222] pt-2">
                    <button
                        onClick={() => setIsOtherExpanded(!isOtherExpanded)}
                        className="flex items-center gap-2 text-[10px] text-[#555] hover:text-[#777] w-full"
                    >
                        <span>{isOtherExpanded ? '▼' : '▶'}</span>
                        <span>Other Breakpoints ({otherClasses.length})</span>
                    </button>

                    {isOtherExpanded && (
                        <div className="flex flex-wrap gap-1.5 mt-2 opacity-60">
                            {otherClasses.map((cls, i) => (
                                <div
                                    key={`${cls}-${i}`}
                                    className="px-1.5 py-0.5 rounded bg-[#1a1a1a] text-[10px] font-mono text-[#666] border border-[#222]"
                                >
                                    {cls}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
