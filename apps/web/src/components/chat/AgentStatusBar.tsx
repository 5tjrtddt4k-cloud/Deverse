'use client';

import { useEffect, useState, useRef } from 'react';
import { observer } from 'mobx-react-lite';
import { useChatStore } from '@/stores';

// ─── Swipe Runner Animation ────────────────────────────────────────────────
// Block elements that create a "running" sweep effect
const RUNNER_FRAMES = [
    '█▓▒░    ',
    ' █▓▒░   ',
    '  █▓▒░  ',
    '   █▓▒░ ',
    '    █▓▒░',
    '░   █▓▒░',
    '▒░   █▓▒',
    '▓▒░   █▓',
    '█▓▒░   █',
    '█▓▒░    ',
];

// ─── Predefined Status Texts ────────────────────────────────────────────────
// Rotating messages — NOT from AI, purely predefined vibes
const PLANNER_TEXTS = [
    'Architecting the blueprint',
    'Mapping the master plan',
    'Designing system topology',
    'Charting the course',
    'Engineering the roadmap',
];

const BACKEND_TEXTS = [
    'Forging the backend',
    'Wiring up the APIs',
    'Crafting data models',
    'Building the engine room',
    'Spinning up services',
];

const FRONTEND_TEXTS = [
    'Painting the interface',
    'Sculpting pixels',
    'Composing components',
    'Weaving the UI fabric',
    'Rendering the experience',
];

const CONCURRENT_TEXTS = [
    'Full-stack turbo mode',
    'Building both sides at once',
    'Dual-wielding code',
    'Parallel construction',
];

const THINKING_TEXTS = [
    'Thinking',
    'Processing',
    'Analyzing',
    'Reasoning',
];

function getContextTexts(activeTypes: Set<string>): string[] {
    const hasBackend = activeTypes.has('backend');
    const hasFrontend = activeTypes.has('frontend');
    const hasPlanner = activeTypes.has('planner');

    if (hasBackend && hasFrontend) return CONCURRENT_TEXTS;
    if (hasPlanner) return PLANNER_TEXTS;
    if (hasBackend) return BACKEND_TEXTS;
    if (hasFrontend) return FRONTEND_TEXTS;
    return THINKING_TEXTS;
}

// ─── Component ─────────────────────────────────────────────────────────────
const AgentStatusBar = observer(() => {
    const chatStore = useChatStore();
    const [runnerFrame, setRunnerFrame] = useState(0);
    const [text, setText] = useState('');
    const textIndexRef = useRef(0);
    const lastPhaseRef = useRef('');

    // Animate runner
    useEffect(() => {
        if (!chatStore.isAiWorking) return;
        const interval = setInterval(() => {
            setRunnerFrame(f => (f + 1) % RUNNER_FRAMES.length);
        }, 80);
        return () => clearInterval(interval);
    }, [chatStore.isAiWorking]);

    // Rotate text every 3.5s
    useEffect(() => {
        if (!chatStore.isAiWorking) return;

        const phase = [...chatStore.activeAgentTypes].join(',');
        if (phase !== lastPhaseRef.current) {
            textIndexRef.current = 0;
            lastPhaseRef.current = phase;
        }

        const texts = getContextTexts(chatStore.activeAgentTypes);
        setText(texts[textIndexRef.current % texts.length]);

        const interval = setInterval(() => {
            textIndexRef.current++;
            const t = getContextTexts(chatStore.activeAgentTypes);
            setText(t[textIndexRef.current % t.length]);
        }, 3500);

        return () => clearInterval(interval);
    }, [chatStore.isAiWorking, chatStore.activeAgentTypes]);

    if (!chatStore.isAiWorking) return null;

    return (
        <div className="flex items-center gap-2 select-none">
            <span className="font-mono text-[10px] text-blue-400/70 leading-none tracking-tight">
                {RUNNER_FRAMES[runnerFrame]}
            </span>
            <span className="text-[11px] text-blue-400 animate-shimmer bg-gradient-to-r from-blue-400 via-blue-200 to-blue-400 bg-[length:200%_100%] bg-clip-text text-transparent">
                {text}
            </span>
        </div>
    );
});

export default AgentStatusBar;
