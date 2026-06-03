'use client';

import { useState, useRef, useEffect } from 'react';
import { Box, Link2, Unlink } from 'lucide-react';
import { Section, GFn, SCFn, parseCssNumeric } from './shared';

// ─── Inline editable side value ──────────────────────────────────────────────

const SideValue = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => {
    const [editing, setEditing] = useState(false);
    const [local, setLocal] = useState(value);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => { if (!editing) setLocal(value); }, [value, editing]);
    useEffect(() => { if (editing) { inputRef.current?.focus(); inputRef.current?.select(); } }, [editing]);

    const parsed = parseCssNumeric(value);
    const display = parsed ? parsed.num : (value || '0');

    if (!editing) {
        return (
            <button
                onClick={() => setEditing(true)}
                className="text-[10px] text-[#777] hover:text-[#ccc] min-w-[20px] text-center transition-colors font-mono leading-none"
            >
                {display}
            </button>
        );
    }

    return (
        <input
            ref={inputRef}
            type="text"
            value={local}
            onChange={e => setLocal(e.target.value)}
            onBlur={() => { setEditing(false); if (local !== value) onChange(local); }}
            onKeyDown={e => {
                e.stopPropagation();
                if (e.key === 'Enter') { onChange(local); setEditing(false); }
                if (e.key === 'Escape') { setLocal(value); setEditing(false); }
            }}
            className="w-[34px] h-[16px] text-[10px] text-center bg-[#333] border border-[#555] rounded text-[#e0e0e0] outline-none font-mono"
        />
    );
};

// ─── Spacing Section ─────────────────────────────────────────────────────────

export const SpacingSection = ({ g, sc }: { g: GFn; sc: SCFn }) => {
    const [linked, setLinked] = useState(false);

    const setAll = (prefix: string, val: string) => {
        sc(`${prefix}Top`, val);
        sc(`${prefix}Right`, val);
        sc(`${prefix}Bottom`, val);
        sc(`${prefix}Left`, val);
    };

    const handleChange = (prop: string, val: string) => {
        if (linked) {
            const prefix = prop.startsWith('margin') ? 'margin' : 'padding';
            setAll(prefix, val);
        } else {
            sc(prop, val);
        }
    };

    const clean = (v: string) => {
        if (!v || v === '0px' || v === '0' || v === 'auto' || v === 'normal') return '0';
        return v;
    };

    return (
        <Section title="Spacing" icon={<Box size={14} />} defaultOpen>
            <div className="relative select-none" style={{ height: 140 }}>
                {/* Margin area (outer) */}
                <div className="absolute inset-0 border border-dashed border-[#333] rounded-lg bg-[#1a1a1a]">
                    <span className="absolute top-[3px] left-[6px] text-[8px] text-[#4a4a4a] uppercase tracking-wider">Margin</span>
                    {/* Top */}
                    <div className="absolute top-[2px] left-1/2 -translate-x-1/2">
                        <SideValue value={clean(g('marginTop', '0'))} onChange={v => handleChange('marginTop', v)} />
                    </div>
                    {/* Right */}
                    <div className="absolute right-[4px] top-1/2 -translate-y-1/2">
                        <SideValue value={clean(g('marginRight', '0'))} onChange={v => handleChange('marginRight', v)} />
                    </div>
                    {/* Bottom */}
                    <div className="absolute bottom-[2px] left-1/2 -translate-x-1/2">
                        <SideValue value={clean(g('marginBottom', '0'))} onChange={v => handleChange('marginBottom', v)} />
                    </div>
                    {/* Left */}
                    <div className="absolute left-[4px] top-1/2 -translate-y-1/2">
                        <SideValue value={clean(g('marginLeft', '0'))} onChange={v => handleChange('marginLeft', v)} />
                    </div>

                    {/* Padding area (inner) */}
                    <div className="absolute inset-[20px] border border-dashed border-[#363636] rounded bg-[#202020]">
                        <span className="absolute top-[2px] left-[5px] text-[8px] text-[#4a4a4a] uppercase tracking-wider">Padding</span>
                        {/* Top */}
                        <div className="absolute top-[1px] left-1/2 -translate-x-1/2">
                            <SideValue value={clean(g('paddingTop', '0'))} onChange={v => handleChange('paddingTop', v)} />
                        </div>
                        {/* Right */}
                        <div className="absolute right-[3px] top-1/2 -translate-y-1/2">
                            <SideValue value={clean(g('paddingRight', '0'))} onChange={v => handleChange('paddingRight', v)} />
                        </div>
                        {/* Bottom */}
                        <div className="absolute bottom-[1px] left-1/2 -translate-x-1/2">
                            <SideValue value={clean(g('paddingBottom', '0'))} onChange={v => handleChange('paddingBottom', v)} />
                        </div>
                        {/* Left */}
                        <div className="absolute left-[3px] top-1/2 -translate-y-1/2">
                            <SideValue value={clean(g('paddingLeft', '0'))} onChange={v => handleChange('paddingLeft', v)} />
                        </div>

                        {/* Content center — link toggle */}
                        <div className="absolute inset-[16px] flex items-center justify-center">
                            <button
                                onClick={() => setLinked(l => !l)}
                                className={`p-1.5 rounded-md transition-colors ${
                                    linked
                                        ? 'bg-[#2a2a4a] text-[#6e85ff]'
                                        : 'text-[#444] hover:text-[#666] hover:bg-[#292929]'
                                }`}
                                title={linked ? 'Unlink sides' : 'Link all sides'}
                            >
                                {linked ? <Link2 size={12} /> : <Unlink size={12} />}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </Section>
    );
};
