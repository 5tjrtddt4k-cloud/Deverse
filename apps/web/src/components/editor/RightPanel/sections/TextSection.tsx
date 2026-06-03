'use client';

import { AlignLeft, AlignCenter, AlignRight, AlignJustify, Type } from 'lucide-react';
import { Section, LabelRow, NumericInput, PropSelect, SegBtns, ColorRow, ContentArea, FONTS, WEIGHTS, GFn, SCFn, DisplayNode } from './shared';

interface TextSectionProps {
    g: GFn;
    sc: SCFn;
    displayNode: DisplayNode | null;
    onTextChange: (v: string) => void;
}

export const TextSection = ({ g, sc, displayNode, onTextChange }: TextSectionProps) => {
    return (
        <Section title="Text" icon={<Type size={14} />}>
            {/* Content */}
            <LabelRow label="Content">
                <ContentArea value={displayNode?.textContent || ''} onChange={onTextChange} />
            </LabelRow>

            {/* Font family */}
            <LabelRow label="Font">
                <PropSelect
                    value={g('fontFamily', 'system-ui')}
                    onChange={v => sc('fontFamily', v)}
                    optgroups={[
                        { label: 'System',       options: FONTS.system },
                        { label: 'Google Fonts', options: FONTS.google },
                    ]}
                />
            </LabelRow>

            {/* Weight */}
            <LabelRow label="Weight">
                <PropSelect value={g('fontWeight', '400')} onChange={v => sc('fontWeight', v)} options={WEIGHTS} />
            </LabelRow>

            {/* Color */}
            <LabelRow label="Color">
                <ColorRow value={g('color', '#000000')} onChange={v => sc('color', v)} />
            </LabelRow>

            {/* Size */}
            <LabelRow label="Size">
                <NumericInput value={g('fontSize', '')} onChange={v => sc('fontSize', v)} placeholder="16" min={0} />
            </LabelRow>

            {/* Letter spacing */}
            <LabelRow label="Letter">
                <NumericInput value={g('letterSpacing', '')} onChange={v => sc('letterSpacing', v)} placeholder="0" />
            </LabelRow>

            {/* Line height */}
            <LabelRow label="Line">
                <NumericInput value={g('lineHeight', '')} onChange={v => sc('lineHeight', v)} placeholder="1.5" />
            </LabelRow>

            {/* Align */}
            <LabelRow label="Align">
                <SegBtns
                    options={[
                        { value: 'left',    icon: <AlignLeft    size={14} />, title: 'Left'    },
                        { value: 'center',  icon: <AlignCenter  size={14} />, title: 'Center'  },
                        { value: 'right',   icon: <AlignRight   size={14} />, title: 'Right'   },
                        { value: 'justify', icon: <AlignJustify size={14} />, title: 'Justify' },
                    ]}
                    value={g('textAlign', 'left')}
                    onChange={v => sc('textAlign', v)}
                />
            </LabelRow>
        </Section>
    );
};
