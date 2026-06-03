'use client';

import { Sparkles } from 'lucide-react';
import { Section, LabelRow, PropInput, GFn, SCFn } from './shared';

export const EffectsSection = ({ g, sc }: { g: GFn; sc: SCFn }) => (
    <Section title="Effects" icon={<Sparkles size={14} />} defaultOpen={false}>
        <LabelRow label="Blur">
            <PropInput value={g('filter', '')} onChange={v => sc('filter', v)} placeholder="blur(0px)" />
        </LabelRow>
        <LabelRow label="Cursor">
            <PropInput value={g('cursor', 'auto')} onChange={v => sc('cursor', v)} placeholder="auto" />
        </LabelRow>
        <LabelRow label="Transition">
            <PropInput value={g('transition', '')} onChange={v => sc('transition', v)} placeholder="all 0.3s ease" />
        </LabelRow>
    </Section>
);
