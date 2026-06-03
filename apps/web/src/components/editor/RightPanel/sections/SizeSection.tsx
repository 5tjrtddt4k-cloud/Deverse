'use client';

import { Maximize2 } from 'lucide-react';
import { Section, LabelRow, TwoCol, NumericInput, PropSelect, CONSTRAINTS, detectConstraint, filterDefault, selectCls, GFn, SCFn } from './shared';

export const SizeSection = ({ g, sc }: { g: GFn; sc: SCFn }) => {
    const wConstraint = detectConstraint(g('width'));
    const hConstraint = detectConstraint(g('height'));

    return (
        <Section title="Size" icon={<Maximize2 size={14} />}>
            <LabelRow label="Width">
                <div className="flex gap-1.5">
                    <div className="flex-1 min-w-0">
                        <NumericInput
                            value={wConstraint === 'fixed' ? g('width', '') : ''}
                            onChange={v => sc('width', v)}
                            placeholder="auto"
                        />
                    </div>
                    <PropSelect
                        value={wConstraint}
                        onChange={v => {
                            if (v === 'fill') sc('width', '100%');
                            else if (v === 'fit') sc('width', 'fit-content');
                            else if (v === 'auto') sc('width', 'auto');
                        }}
                        options={CONSTRAINTS}
                        className={`${selectCls} w-[82px] shrink-0`}
                    />
                </div>
            </LabelRow>
            <LabelRow label="Height">
                <div className="flex gap-1.5">
                    <div className="flex-1 min-w-0">
                        <NumericInput
                            value={hConstraint === 'fixed' ? g('height', '') : ''}
                            onChange={v => sc('height', v)}
                            placeholder="auto"
                        />
                    </div>
                    <PropSelect
                        value={hConstraint}
                        onChange={v => {
                            if (v === 'fill') sc('height', '100%');
                            else if (v === 'fit') sc('height', 'fit-content');
                            else if (v === 'auto') sc('height', 'auto');
                        }}
                        options={CONSTRAINTS}
                        className={`${selectCls} w-[82px] shrink-0`}
                    />
                </div>
            </LabelRow>
            <TwoCol>
                <NumericInput value={filterDefault(g('minWidth'))}  onChange={v => sc('minWidth', v)}  placeholder="Min W" min={0} />
                <NumericInput value={filterDefault(g('maxWidth'))}  onChange={v => sc('maxWidth', v)}  placeholder="Max W" min={0} />
            </TwoCol>
            <TwoCol>
                <NumericInput value={filterDefault(g('minHeight'))} onChange={v => sc('minHeight', v)} placeholder="Min H" min={0} />
                <NumericInput value={filterDefault(g('maxHeight'))} onChange={v => sc('maxHeight', v)} placeholder="Max H" min={0} />
            </TwoCol>
        </Section>
    );
};
