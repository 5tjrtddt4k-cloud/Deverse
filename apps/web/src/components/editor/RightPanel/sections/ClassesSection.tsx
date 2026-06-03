'use client';

import { Code2 } from 'lucide-react';
import { Section, DisplayNode } from './shared';
import { ClassManager } from '../ClassManager';

interface ClassesSectionProps {
    displayNode: DisplayNode | null;
    onChange: (v: string) => void;
    currentWidth: number;
}

export const ClassesSection = ({ displayNode, onChange, currentWidth }: ClassesSectionProps) => (
    <Section title="Classes" icon={<Code2 size={14} />} defaultOpen={false}>
        <ClassManager
            value={displayNode?.className || ''}
            onChange={onChange}
            currentWidth={currentWidth}
        />
    </Section>
);
