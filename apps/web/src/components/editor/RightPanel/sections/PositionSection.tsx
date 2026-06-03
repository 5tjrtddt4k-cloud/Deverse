'use client';

import { Move } from 'lucide-react';
import { Section, LabelRow, TwoCol, NumericInput, PropSelect, GFn, SCFn } from './shared';

export const PositionSection = ({ g, sc }: { g: GFn; sc: SCFn }) => {
    const pos = g('position', 'static');
    return (
        <Section title="Position" icon={<Move size={14} />}>
            <LabelRow label="Type">
                <PropSelect
                    value={pos}
                    onChange={v => sc('position', v)}
                    options={[
                        { value: 'static',   label: 'Static'   },
                        { value: 'relative', label: 'Relative' },
                        { value: 'absolute', label: 'Absolute' },
                        { value: 'fixed',    label: 'Fixed'    },
                        { value: 'sticky',   label: 'Sticky'   },
                    ]}
                />
            </LabelRow>
            {(pos === 'absolute' || pos === 'fixed') && (
                <TwoCol>
                    <NumericInput value={g('left', '')} onChange={v => sc('left', v)}  placeholder="X" />
                    <NumericInput value={g('top', '')}  onChange={v => sc('top', v)}   placeholder="Y" />
                </TwoCol>
            )}
        </Section>
    );
};
