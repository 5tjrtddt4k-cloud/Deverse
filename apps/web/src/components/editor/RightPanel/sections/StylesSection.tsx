'use client';

import React from 'react';
import { Paintbrush } from 'lucide-react';
import { Section, LabelRow, TwoCol, NumericInput, PropInput, PropSelect, YesNo, ColorRow, GFn, SCFn, isGradientValue } from './shared';

export const StylesSection = ({ g, sc }: { g: GFn; sc: SCFn }) => {
    const opacityVal = parseFloat(g('opacity', '1'));
    const isVisible  = g('visibility', 'visible') !== 'hidden';
    const hasBorder  = !!g('borderColor') && g('borderColor') !== 'transparent';
    const val        = isNaN(opacityVal) ? 1 : opacityVal;

    // CSS gradients live in backgroundImage, solid colors in backgroundColor.
    // Read: prefer backgroundImage if it contains a gradient, else use backgroundColor.
    const bgImage = g('backgroundImage', 'none');
    const bgColor = g('backgroundColor', 'transparent');
    const fillValue = (bgImage !== 'none' && isGradientValue(bgImage)) ? bgImage : bgColor;

    // Write: route gradient values to backgroundImage and solid colors to backgroundColor.
    const handleFillChange = (v: string) => {
        if (isGradientValue(v)) {
            sc('backgroundImage', v);
            sc('backgroundColor', 'transparent');
        } else {
            sc('backgroundColor', v);
            sc('backgroundImage', 'none');
        }
    };

    return (
        <Section title="Styles" icon={<Paintbrush size={14} />}>
            {/* Opacity + slider */}
            <LabelRow label="Opacity">
                <div className="flex items-center gap-2 min-w-0">
                    <div className="w-[52px] shrink-0">
                        <PropInput
                            value={g('opacity', '1')}
                            onChange={v => sc('opacity', v)}
                            placeholder="1"
                        />
                    </div>
                    <input
                        type="range" min={0} max={1} step={0.01}
                        value={val}
                        onChange={e => sc('opacity', e.target.value)}
                        className="flex-1 h-[3px] rounded-full cursor-pointer outline-none min-w-0"
                        style={{
                            WebkitAppearance: 'none',
                            appearance: 'none',
                            background: `linear-gradient(to right, #6e85ff 0%, #6e85ff ${val * 100}%, #333 ${val * 100}%, #333 100%)`,
                        } as React.CSSProperties}
                    />
                </div>
            </LabelRow>

            {/* Visible */}
            <LabelRow label="Visible">
                <YesNo value={isVisible} onChange={v => sc('visibility', v ? 'visible' : 'hidden')} />
            </LabelRow>

            {/* Fill */}
            <LabelRow label="Fill">
                <ColorRow value={fillValue} onChange={handleFillChange} />
            </LabelRow>

            {/* Overflow */}
            <LabelRow label="Overflow">
                <PropSelect
                    value={g('overflow', 'visible')}
                    onChange={v => sc('overflow', v)}
                    options={[
                        { value: 'visible', label: 'Visible' },
                        { value: 'hidden',  label: 'Hidden'  },
                        { value: 'auto',    label: 'Auto'    },
                        { value: 'scroll',  label: 'Scroll'  },
                    ]}
                />
            </LabelRow>

            {/* Radius */}
            <LabelRow label="Radius">
                <NumericInput value={g('borderRadius', '')} onChange={v => sc('borderRadius', v)} placeholder="0px" min={0} />
            </LabelRow>

            {/* Border color */}
            <LabelRow label="Border">
                <ColorRow value={g('borderColor', 'transparent')} onChange={v => sc('borderColor', v)} />
            </LabelRow>
            {hasBorder && (
                <TwoCol>
                    <NumericInput
                        value={g('borderWidth', '1px')}
                        onChange={v => sc('borderWidth', v)}
                        placeholder="1px"
                        min={0}
                    />
                    <PropSelect
                        value={g('borderStyle', 'solid')}
                        onChange={v => sc('borderStyle', v)}
                        options={[
                            { value: 'solid',  label: 'Solid'  },
                            { value: 'dashed', label: 'Dashed' },
                            { value: 'dotted', label: 'Dotted' },
                            { value: 'none',   label: 'None'   },
                        ]}
                    />
                </TwoCol>
            )}

            {/* Shadow */}
            <LabelRow label="Shadow">
                <PropInput value={g('boxShadow', '')} onChange={v => sc('boxShadow', v)} placeholder="Add..." />
            </LabelRow>
        </Section>
    );
};
