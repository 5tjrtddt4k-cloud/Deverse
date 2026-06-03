'use client';

import { useState, useRef, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ServerStackIcon, PaintBrushIcon, ChevronDownIcon, ClipboardDocumentListIcon, ChartBarIcon, ShoppingCartIcon, ChatBubbleLeftRightIcon, BuildingOfficeIcon, ChartBarSquareIcon, PresentationChartBarIcon } from '@heroicons/react/24/outline';
import { LightBulbIcon, PaperAirplaneIcon } from '@heroicons/react/24/solid';
import StarField from './StarField';

type ProjectType = 'full_stack_app' | 'frontend_only' | 'data_visualizer' | 'slides';

const PROJECT_TYPES: { value: ProjectType; label: string; description: string; icon: ReactNode }[] = [
    {
        value: 'full_stack_app',
        label: 'Full Stack App',
        description: 'Backend API + Frontend UI with database',
        icon: <ServerStackIcon className="w-4 h-4" />,
    },
    {
        value: 'frontend_only',
        label: 'Frontend Only',
        description: 'UI only — no backend, no database',
        icon: <PaintBrushIcon className="w-4 h-4" />,
    },
    {
        value: 'data_visualizer',
        label: 'Data Dashboard',
        description: 'Upload data → interactive charts & tables',
        icon: <ChartBarSquareIcon className="w-4 h-4" />,
    },
    {
        value: 'slides',
        label: 'Slide Deck',
        description: 'Upload data → web-based presentation',
        icon: <PresentationChartBarIcon className="w-4 h-4" />,
    },
];

export default function DashboardPanel() {
    const router = useRouter();
    const [description, setDescription] = useState('');
    const [projectType, setProjectType] = useState<ProjectType>('full_stack_app');
    const [showDropdown, setShowDropdown] = useState(false);
    const [welcomeMessage, setWelcomeMessage] = useState('What will we build today?');
    const dropdownRef = useRef<HTMLDivElement>(null);

    // Simulated username from auth
    const userName = 'Kunal';

    // Fun random prompts to show when component mounts (on login/visit)
    useEffect(() => {
        const prompts = [
            `Hey ${userName}, ready to build something cool?`,
            `What's on your mind today, ${userName}?`,
            `Let's bring your next big idea to life, ${userName}.`,
            `Got a spark of genius, ${userName}? Let's code it.`,
            `Welcome back, ${userName}! What are we creating?`,
            `Dream it up, ${userName}. We'll build it.`,
        ];
        const randomIndex = Math.floor(Math.random() * prompts.length);
        setWelcomeMessage(prompts[randomIndex]);
    }, []);

    useEffect(() => {
        const handleClick = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setShowDropdown(false);
            }
        };
        document.addEventListener('mousedown', handleClick);
        return () => document.removeEventListener('mousedown', handleClick);
    }, []);

    const handleSend = () => {
        if (!description.trim()) return;
        sessionStorage.setItem('new-project-prefill', JSON.stringify({
            description: description.trim(),
            projectType,
        }));
        router.push('/projects/new');
        setDescription('');
    };

    const selectedType = PROJECT_TYPES.find(t => t.value === projectType)!;

    return (
        <div className="relative min-h-screen w-full overflow-hidden">
            {/* Background */}
            <div className="absolute inset-0 bg-black" />
            <div
                className="absolute inset-0 "
                style={{
                    background: 'radial-gradient(80% 77% at 50% 100%, #004cff -18.31% 0, #2465ff33 68.12%, rgb(0 0 0 / 0%) 108%)',
                }}
            />

            {/* Stars */}
            <StarField />

            {/* Content */}
            <div className="relative z-10 flex flex-col items-center justify-center min-h-screen px-6 pt-20">

                {/* Hero Text */}
                <div className="flex flex-col items-center text-center mb-10">
                    <h1 className="text-4xl md:text-[32px] font-semibold text-transparent bg-clip-text bg-gradient-to-b from-white to-white/60 tracking-tight leading-tight">
                        {welcomeMessage}
                    </h1>
                    <p className="mt-2 text-white/50 text-[15px] font-medium max-w-lg">
                        Describe your app idea, and let the agents handle the rest.
                    </p>
                </div>

                <div className="w-full max-w-3xl">
                    {/* Input box */}
                    <div className="relative group w-full">
                        {/* Shimmering animated border */}
                        <div className="absolute inset-0 rounded-2xl pointer-events-none">
                            <div className="absolute inset-[-2px] rounded-2xl overflow-hidden">
                                <div className="absolute inset-[-500%] animate-[spin_4s_linear_infinite] bg-[conic-gradient(from_90deg_at_50%_50%,#2e2e3a_0%,#2e2e3a_40%,#d1d5db_50%,#2e2e3a_60%,#2e2e3a_100%)] opacity-70 group-hover:opacity-100 transition-opacity duration-500" />
                            </div>
                        </div>

                        <div className="relative z-10 rounded-[15px] bg-[#1D1D1D] flex flex-col w-full h-full">
                            {/* Textarea */}
                            <textarea
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleSend();
                                }}
                                placeholder="Describe the application you want to build..."
                                rows={2}
                                className="w-full px-5 pt-4 pb-2 bg-transparent text-white text-[14px] outline-none resize-none placeholder:text-[#555]"
                            />

                            {/* Bottom bar */}
                            <div className="flex items-center justify-end gap-2 px-4 pb-4">
                                {/* Project type dropdown */}
                                <div className="relative" ref={dropdownRef}>
                                    <button
                                        onClick={() => setShowDropdown(v => !v)}
                                        className={`flex items-center gap-1.5 px-3 h-[28px] rounded-lg text-[11px] transition-all
                                        ${showDropdown
                                                ? 'bg-[#3d3d3d] text-white shadow-inner'
                                                : 'bg-[#2d2d2d] hover:bg-[#333] text-[#777] hover:text-[#aaa]'
                                            }`}
                                    >
                                        <ChevronDownIcon className={`w-3 h-3 flex-shrink-0 transition-transform duration-200 ${showDropdown ? 'rotate-180' : ''}`} />
                                        <span>{selectedType.label}</span>
                                    </button>

                                    {/* Dropdown cards */}
                                    {showDropdown && (
                                        <div className="absolute top-full mt-2 right-0 w-[320px] rounded-xl border border-[#2a2a2a] shadow-2xl z-50 p-2"
                                            style={{ background: '#1a1a1a' }}>
                                            <div className="flex flex-col gap-2">
                                                {PROJECT_TYPES.map((type) => (
                                                    <button
                                                        key={type.value}
                                                        onClick={() => {
                                                            setProjectType(type.value);
                                                            setShowDropdown(false);
                                                        }}
                                                        className={`w-full flex items-start gap-3 px-3 py-3 rounded-lg border text-left transition-all duration-150
                                                        ${projectType === type.value
                                                                ? 'border-blue-500 bg-blue-500/10'
                                                                : 'border-[#2a2a2a] bg-[#131313] hover:border-[#444]'
                                                            }`}
                                                    >
                                                        <div className={`mt-0.5 flex-shrink-0 ${projectType === type.value ? 'text-blue-400' : 'text-[#888]'}`}>
                                                            {type.icon}
                                                        </div>
                                                        <div>
                                                            <div className={`text-[13px] font-medium ${projectType === type.value ? 'text-blue-400' : 'text-white'}`}>
                                                                {type.label}
                                                            </div>
                                                            <div className="text-[11px] text-[#666] mt-0.5 leading-snug">
                                                                {type.description}
                                                            </div>
                                                        </div>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Lightbulb / Optimize idea button */}
                                <button
                                    title="Optimize prompt"
                                    className="flex items-center justify-center w-[28px] h-[28px] rounded-lg  bg-[#2d2d2d] hover:border-[1px] hover:border-[#555] hover:bg-[#292929] text-[#777] hover:text-[#aaa] transition-all"
                                >
                                    <LightBulbIcon className="w-4 h-4" />
                                </button>

                                {/* Send button */}
                                <button
                                    onClick={handleSend}
                                    disabled={!description.trim()}
                                    title="Send (⌘↵)"
                                    className={`flex items-center justify-center w-[28px] h-[28px] rounded-lg disabled:cursor-not-allowed transition-all ${description.trim()
                                        ? 'bg-[#296AED] text-white hover:bg-[#296AED]/90'
                                        : 'bg-[#2d2d2d] hover:bg-[#292929] text-[#777] hover:text-[#aaa]'
                                        }`}
                                >
                                    <PaperAirplaneIcon className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Sample Prompts */}
                    <div className="mt-8 flex flex-wrap justify-center gap-3 w-full max-w-2xl mx-auto">
                        {[
                            {
                                icon: <ClipboardDocumentListIcon className="w-4 h-4 text-blue-400" />,
                                title: 'Task Manager',
                                fullPrompt: 'Build a modern task management app with drag-and-drop Kanban boards, due dates, priority tags, and a dark mode toggle. Use a clean, sleek UI.'
                            },
                            {
                                icon: <ChartBarIcon className="w-4 h-4 text-emerald-400" />,
                                title: 'Finance Dashboard',
                                fullPrompt: 'Create a personal finance dashboard that shows dummy data for monthly expenses, income charts, and recent transactions. Make it look professional with a sidebar navigation.'
                            },
                            {
                                icon: <ShoppingCartIcon className="w-4 h-4 text-amber-400" />,
                                title: 'E-commerce Store',
                                fullPrompt: 'Generate a sleek e-commerce storefront for a clothing brand. Include a product grid with hover effects, a shopping cart drawer, and a dedicated product details page.'
                            },
                            {
                                icon: <ChatBubbleLeftRightIcon className="w-4 h-4 text-purple-400" />,
                                title: 'AI Chat Interface',
                                fullPrompt: 'Design a beautiful conversational AI chat interface. It needs a sidebar for chat history, a main message area with user and AI bubbles, and a sticky input area at the bottom.'
                            },
                            {
                                icon: <BuildingOfficeIcon className="w-4 h-4 text-rose-400" />,
                                title: 'Patient Management',
                                fullPrompt: 'Build a hospital patient management system. It should have a dashboard showing admitted patients, available beds, a staff roster, and a detailed modal for individual patient medical records.'
                            },
                        ].map((prompt, i) => (
                            <button
                                key={i}
                                onClick={() => setDescription(prompt.fullPrompt)}
                                className="flex items-center justify-center gap-2 px-4 py-2 rounded-full border border-[#2a2a2a] bg-[#1a1a1a] hover:bg-[#252525] hover:border-[#444] text-[#aaa] hover:text-white transition-all text-sm group"
                            >
                                <span className="opacity-90 group-hover:scale-110 transition-transform">{prompt.icon}</span>
                                <span>{prompt.title}</span>
                                <span className="text-[#555] ml-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">→</span>
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
