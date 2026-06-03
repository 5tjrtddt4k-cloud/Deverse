'use client';

import { useState, useEffect, useRef, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { XMarkIcon, ServerStackIcon, PaintBrushIcon, SparklesIcon, ChartBarSquareIcon, PresentationChartBarIcon } from '@heroicons/react/24/solid';
import axiosInstance from '@/libs/axios';
import { API_URL } from '@/config/env';
import Cookies from 'js-cookie';
import ThemePicker from './ThemePicker';

interface CreateProjectModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialDescription?: string;
    initialProjectType?: ProjectType;
}

type ProjectType = 'full_stack_app' | 'frontend_only' | 'data_visualizer' | 'slides';

const PROJECT_TYPES: { value: ProjectType; label: string; description: string; icon: ReactNode }[] = [
    {
        value: 'full_stack_app',
        label: 'Full-Stack App',
        description: 'Backend API + Frontend UI with database',
        icon: <ServerStackIcon className="w-5 h-5" />,
    },
    {
        value: 'frontend_only',
        label: 'Frontend Only',
        description: 'UI only — no backend, no database',
        icon: <PaintBrushIcon className="w-5 h-5" />,
    },
    {
        value: 'data_visualizer',
        label: 'Data Dashboard',
        description: 'Upload data → interactive charts & tables',
        icon: <ChartBarSquareIcon className="w-5 h-5" />,
    },
    {
        value: 'slides',
        label: 'Slide Deck',
        description: 'Upload data → web-based presentation',
        icon: <PresentationChartBarIcon className="w-5 h-5" />,
    },
];

export default function CreateProjectModal({ isOpen, onClose, initialDescription, initialProjectType }: CreateProjectModalProps) {
    const router = useRouter();
    const [projectName, setProjectName] = useState('');
    const [projectDescription, setProjectDescription] = useState('');
    const [projectType, setProjectType] = useState<ProjectType>('full_stack_app');
    const [selectedThemeId, setSelectedThemeId] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isOptimizing, setIsOptimizing] = useState(false);
    const [error, setError] = useState('');
    // State (not ref) so "Undo optimize" button renders reactively
    const [originalPrompt, setOriginalPrompt] = useState<string | null>(null);
    // Abort controller for cancelling in-flight optimize stream
    const abortControllerRef = useRef<AbortController | null>(null);
    // Textarea ref for auto-scrolling during stream
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    // Close on escape key
    useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !isLoading && !isOptimizing) onClose();
        };
        if (isOpen) {
            document.addEventListener('keydown', handleEscape);
            document.body.style.overflow = 'hidden';
        }
        return () => {
            document.removeEventListener('keydown', handleEscape);
            document.body.style.overflow = 'unset';
        };
    }, [isOpen, onClose, isLoading, isOptimizing]);

    // Reset form when modal opens; abort any in-flight stream on close
    useEffect(() => {
        if (isOpen) {
            setProjectName('');
            setProjectDescription(initialDescription ?? '');
            setProjectType(initialProjectType ?? 'full_stack_app');
            setSelectedThemeId('');
            setError('');
            setIsOptimizing(false);
            setOriginalPrompt(null);
        } else {
            abortControllerRef.current?.abort();
            abortControllerRef.current = null;
        }
    }, [isOpen, initialDescription, initialProjectType]);

    // Auto-scroll textarea to bottom as tokens stream in
    useEffect(() => {
        if (isOptimizing && textareaRef.current) {
            textareaRef.current.scrollTop = textareaRef.current.scrollHeight;
        }
    }, [projectDescription, isOptimizing]);

    if (!isOpen) return null;

    const handleOptimize = async () => {
        if (!projectDescription.trim()) return;

        setIsOptimizing(true);
        setError('');
        // Save original so user can undo
        const savedOriginal = projectDescription;
        setOriginalPrompt(savedOriginal);
        // Clear textarea — tokens will stream in
        setProjectDescription('');

        // Set up abort controller
        const controller = new AbortController();
        abortControllerRef.current = controller;

        try {
            const csrfToken = Cookies.get('csrftoken');
            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
            };
            if (csrfToken) {
                headers['X-CSRFToken'] = csrfToken;
            }

            const response = await fetch(`${API_URL}/api/projects/optimize-prompt/`, {
                method: 'POST',
                credentials: 'include',
                headers,
                body: JSON.stringify({
                    raw_prompt: savedOriginal.trim(),
                    project_type: projectType,
                }),
                signal: controller.signal,
            });

            if (!response.ok) {
                const data = await response.json().catch(() => null);
                throw new Error(data?.detail || `Request failed (${response.status})`);
            }

            const reader = response.body?.getReader();
            if (!reader) throw new Error('No response stream available');

            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });

                // Parse SSE events from buffer — split on double newline (SSE delimiter)
                const events = buffer.split('\n\n');
                // Keep the last (potentially incomplete) event in buffer
                buffer = events.pop() || '';

                for (const event of events) {
                    for (const line of event.split('\n')) {
                        if (!line.startsWith('data: ')) continue;
                        const jsonStr = line.slice(6).trim();
                        if (!jsonStr) continue;

                        try {
                            const parsed = JSON.parse(jsonStr);

                            if (parsed.token) {
                                setProjectDescription((prev) => prev + parsed.token);
                            } else if (parsed.error) {
                                setError(parsed.error);
                                setOriginalPrompt(null);
                            }
                            // parsed.done — stream finished, nothing extra needed
                        } catch {
                            // Skip malformed SSE lines
                        }
                    }
                }
            }
        } catch (err: any) {
            if (err.name === 'AbortError') return; // User cancelled
            const errorMsg = err.message || 'Failed to optimize prompt. Please try again.';
            setError(errorMsg);
            // Restore original on error
            setProjectDescription(savedOriginal);
            setOriginalPrompt(null);
        } finally {
            setIsOptimizing(false);
            abortControllerRef.current = null;
        }
    };

    const handleUndoOptimize = () => {
        if (originalPrompt !== null) {
            setProjectDescription(originalPrompt);
            setOriginalPrompt(null);
        }
    };

    const handleCreate = async () => {
        if (!projectName.trim() || !projectDescription.trim()) return;

        setIsLoading(true);
        setError('');

        try {
            const response = await axiosInstance.post('/api/projects/', {
                name: projectName.trim(),
                description: projectDescription.trim(),
                project_type: projectType,
                theme_id: selectedThemeId,
                skip_agent: false,
            });

            // Success - close modal and redirect to setup page
            onClose();
            if (response.data?.id) {
                router.push(`/setup/${response.data.id}`);
            }
        } catch (err: any) {
            const errorMsg = err.response?.data?.detail || err.response?.data?.message || 'Failed to create project';
            setError(errorMsg);
            console.error('Create project error:', err);
        } finally {
            setIsLoading(false);
        }
    };

    const isValid = projectName.trim() && projectDescription.trim();
    const isBusy = isLoading || isOptimizing;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center"
            onClick={!isBusy ? onClose : undefined}
        >
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

            {/* Modal */}
            <div
                className="relative w-full max-w-2xl mx-4 rounded-xl overflow-hidden max-h-[90vh] flex flex-col"
                style={{ background: '#1a1a1a' }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-[#2a2a2a]">
                    <h2 className="text-white text-[14px] font-medium">Create New Project</h2>
                    <button
                        onClick={onClose}
                        disabled={isBusy}
                        className="text-[#888888] hover:text-white transition-colors disabled:opacity-50"
                    >
                        <XMarkIcon className="w-5 h-5" />
                    </button>
                </div>

                {/* Content */}
                <div className="p-5 space-y-4 overflow-y-auto flex-1">
                    {/* Error Message */}
                    {error && (
                        <div className="px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-[12px]">
                            {error}
                        </div>
                    )}

                    {/* Project Name */}
                    <div>
                        <label className="block text-[#888888] text-[12px] mb-2">
                            Project Name
                        </label>
                        <input
                            type="text"
                            value={projectName}
                            onChange={(e) => setProjectName(e.target.value)}
                            placeholder="Enter project name"
                            disabled={isBusy}
                            className="w-full px-4 py-3 rounded-lg bg-[#131313] border border-[#2a2a2a] text-white text-[13px] outline-none focus:border-blue-500/50 transition-colors placeholder:text-[#555] disabled:opacity-50"
                            autoFocus
                        />
                    </div>

                    {/* Project Description */}
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <label className="block text-[#888888] text-[12px]">
                                Project Description <span className="text-blue-400">*</span>
                            </label>
                            <div className="flex items-center gap-2">
                                {originalPrompt !== null && !isOptimizing && (
                                    <button
                                        type="button"
                                        onClick={handleUndoOptimize}
                                        disabled={isBusy}
                                        className="text-[11px] text-[#888888] hover:text-white transition-colors disabled:opacity-50"
                                    >
                                        Undo optimize
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={handleOptimize}
                                    disabled={!projectDescription.trim() || isBusy}
                                    className="px-2.5 py-1 rounded-md bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/30 hover:border-purple-500/50 disabled:opacity-40 disabled:cursor-not-allowed text-purple-300 text-[11px] font-medium transition-all flex items-center gap-1.5"
                                >
                                    {isOptimizing ? (
                                        <>
                                            <svg className="animate-spin w-3 h-3" viewBox="0 0 24 24" fill="none">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                            </svg>
                                            Optimizing...
                                        </>
                                    ) : (
                                        <>
                                            <SparklesIcon className="w-3.5 h-3.5" />
                                            Optimize Prompt
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                        <textarea
                            ref={textareaRef}
                            value={projectDescription}
                            onChange={(e) => {
                                setProjectDescription(e.target.value);
                                // Clear undo state if user manually edits after optimization
                                if (originalPrompt !== null) {
                                    setOriginalPrompt(null);
                                }
                            }}
                            placeholder={isOptimizing ? 'Generating optimized specification...' : 'Describe what you want to build. Be as detailed as possible - this helps AI understand your project better.'}
                            rows={8}
                            disabled={isLoading}
                            readOnly={isOptimizing}
                            className={`w-full px-4 py-3 rounded-lg bg-[#131313] border text-white text-[13px] outline-none transition-colors placeholder:text-[#555] resize-none disabled:opacity-50 ${isOptimizing ? 'border-purple-500/30' : 'border-[#2a2a2a] focus:border-blue-500/50'
                                }`}
                        />
                        <p className="mt-1.5 text-[#555] text-[11px]">
                            {isOptimizing
                                ? 'AI is expanding your idea into a detailed specification...'
                                : 'Tip: Write a rough idea and click "Optimize Prompt" to let AI expand it into a detailed spec.'
                            }
                        </p>
                    </div>

                    {/* Project Type Selection */}
                    <div>
                        <label className="block text-[#888888] text-[12px] mb-2">
                            Project Type
                        </label>
                        <div className="grid grid-cols-2 gap-3">
                            {PROJECT_TYPES.map((type) => (
                                <button
                                    key={type.value}
                                    type="button"
                                    onClick={() => setProjectType(type.value)}
                                    disabled={isBusy}
                                    className={`
                                        relative px-4 py-3 rounded-lg border text-left transition-all duration-150
                                        ${projectType === type.value
                                            ? 'border-blue-500 bg-blue-500/10'
                                            : 'border-[#2a2a2a] bg-[#131313] hover:border-[#444]'
                                        }
                                        disabled:opacity-50 disabled:cursor-not-allowed
                                    `}
                                >
                                    <div className={`mb-1.5 ${projectType === type.value ? 'text-blue-400' : 'text-[#888888]'}`}>
                                        {type.icon}
                                    </div>
                                    <div className={`text-[13px] font-medium ${projectType === type.value ? 'text-blue-400' : 'text-white'}`}>
                                        {type.label}
                                    </div>
                                    <div className="text-[11px] text-[#666] mt-0.5">
                                        {type.description}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Theme Selection */}
                    <ThemePicker
                        selectedThemeId={selectedThemeId}
                        onSelect={setSelectedThemeId}
                        disabled={isBusy}
                    />
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-[#2a2a2a]">
                    <button
                        onClick={onClose}
                        disabled={isBusy}
                        className="px-4 py-2 rounded-lg text-[#888888] hover:text-white text-[12px] transition-colors disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleCreate}
                        disabled={!isValid || isBusy}
                        className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white text-[12px] font-medium transition-colors flex items-center gap-2"
                    >
                        {isLoading && (
                            <svg className="animate-spin w-3.5 h-3.5" viewBox="0 0 24 24" fill="none">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                            </svg>
                        )}
                        {isLoading ? 'Creating...' : 'Create Project'}
                    </button>
                </div>
            </div>
        </div>
    );
}
