'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
    ArrowLeftIcon,
    ServerStackIcon,
    PaintBrushIcon,
    SparklesIcon,
    ArrowRightIcon,
    XMarkIcon,
    CheckIcon,
    PhotoIcon,
    ChartBarSquareIcon,
    PresentationChartBarIcon,
    ArrowUpTrayIcon,
    TableCellsIcon,
} from '@heroicons/react/24/solid';
import axiosInstance from '@/libs/axios';
import { API_URL } from '@/config/env';
import Cookies from 'js-cookie';
import ThemeStylesModal from '@/components/dashboard/ThemeStylesModal';
import { THEMES } from '@/data/themes';

type ProjectType = 'full_stack_app' | 'frontend_only' | 'data_visualizer' | 'slides';

const PROJECT_TYPES = [
    {
        value: 'full_stack_app' as ProjectType,
        label: 'Full-Stack App',
        description: 'Backend API + database + frontend UI',
        icon: ServerStackIcon,
        badge: 'Recommended',
    },
    {
        value: 'frontend_only' as ProjectType,
        label: 'Frontend Only',
        description: 'Pure UI — no backend, no database',
        icon: PaintBrushIcon,
        badge: null,
    },
    {
        value: 'data_visualizer' as ProjectType,
        label: 'Data Dashboard',
        description: 'Upload data → interactive charts & tables',
        icon: ChartBarSquareIcon,
        badge: 'New',
    },
    {
        value: 'slides' as ProjectType,
        label: 'Slide Deck',
        description: 'Upload data → web-based presentation',
        icon: PresentationChartBarIcon,
        badge: 'New',
    },
];

export default function NewProjectPage() {
    const router = useRouter();

    const [projectName, setProjectName] = useState('');
    const [projectDescription, setProjectDescription] = useState('');
    const [projectType, setProjectType] = useState<ProjectType>('full_stack_app');
    const [selectedThemeId, setSelectedThemeId] = useState('');
    const [themeConfig, setThemeConfig] = useState<Record<string, string>>({});
    const [stylesModalOpen, setStylesModalOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [isOptimizing, setIsOptimizing] = useState(false);
    const [error, setError] = useState('');

    // Reference images
    const [referenceImages, setReferenceImages] = useState<File[]>([]);
    const imageInputRef = useRef<HTMLInputElement>(null);

    // Data source (for data_visualizer / slides)
    const [dataFile, setDataFile] = useState<File | null>(null);
    const [dataSchema, setDataSchema] = useState<{
        sheets: { name: string; row_count: number; columns: { name: string; inferred_type: string; null_count: number; unique_count: number }[]; truncated: boolean }[];
        total_rows: number;
        total_sheets: number;
    } | null>(null);
    const [isUploadingData, setIsUploadingData] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const dataInputRef = useRef<HTMLInputElement>(null);

    // Split-pane editor state
    const [optimizeMode, setOptimizeMode] = useState(false);
    const [optimizedContent, setOptimizedContent] = useState('');
    const [optimizeDone, setOptimizeDone] = useState(false);

    const abortControllerRef = useRef<AbortController | null>(null);
    const optimizedTextareaRef = useRef<HTMLTextAreaElement>(null);
    const nameInputRef = useRef<HTMLInputElement>(null);

    // Read prefill from sessionStorage
    useEffect(() => {
        const raw = sessionStorage.getItem('new-project-prefill');
        if (raw) {
            try {
                const { description, projectType: type } = JSON.parse(raw);
                if (description) setProjectDescription(description);
                if (type) setProjectType(type as ProjectType);
            } catch {}
            sessionStorage.removeItem('new-project-prefill');
        }
        nameInputRef.current?.focus();
    }, []);

    useEffect(() => {
        return () => { abortControllerRef.current?.abort(); };
    }, []);

    // Auto-scroll the AI pane as tokens stream in
    useEffect(() => {
        if (isOptimizing && optimizedTextareaRef.current) {
            optimizedTextareaRef.current.scrollTop = optimizedTextareaRef.current.scrollHeight;
        }
    }, [optimizedContent, isOptimizing]);

    // Clear data file when switching away from data project types
    useEffect(() => {
        if (projectType !== 'data_visualizer' && projectType !== 'slides') {
            setDataFile(null);
            setDataSchema(null);
        }
    }, [projectType]);

    const isDataProject = projectType === 'data_visualizer' || projectType === 'slides';

    const formatFileSize = (bytes: number) => {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    };

    const handleDataFile = async (file: File) => {
        const ext = file.name.split('.').pop()?.toLowerCase();
        if (!ext || !['xlsx', 'xls', 'csv', 'tsv'].includes(ext)) {
            setError('Unsupported file type. Use .xlsx, .csv, or .tsv');
            return;
        }
        if (file.size > 25 * 1024 * 1024) {
            setError('File too large. Maximum size is 25 MB.');
            return;
        }

        setDataFile(file);
        setDataSchema(null);
        setIsUploadingData(true);
        setError('');

        try {
            const formData = new FormData();
            formData.append('file', file);
            const res = await axiosInstance.post('/api/data/upload/', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            setDataSchema(res.data.schema);
        } catch (err: any) {
            setError(err.response?.data?.error || 'Failed to parse file');
            setDataFile(null);
        } finally {
            setIsUploadingData(false);
        }
    };

    const handleDataFileDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files[0];
        if (file) handleDataFile(file);
    };

    const handleRemoveDataFile = () => {
        setDataFile(null);
        setDataSchema(null);
    };

    const handleOptimize = async () => {
        if (!projectDescription.trim()) return;

        setOptimizeMode(true);
        setOptimizedContent('');
        setOptimizeDone(false);
        setIsOptimizing(true);
        setError('');

        const controller = new AbortController();
        abortControllerRef.current = controller;

        try {
            const csrfToken = Cookies.get('csrftoken');

            // Use FormData when images are attached (multipart), otherwise JSON
            let body: FormData | string;
            const headers: Record<string, string> = {};
            if (csrfToken) headers['X-CSRFToken'] = csrfToken;

            if (referenceImages.length > 0) {
                const fd = new FormData();
                fd.append('raw_prompt', projectDescription.trim());
                fd.append('project_type', projectType);
                if (selectedThemeId) fd.append('theme_id', selectedThemeId);
                for (const img of referenceImages) fd.append('images', img);
                body = fd;
                // No Content-Type header — browser sets multipart boundary automatically
            } else {
                headers['Content-Type'] = 'application/json';
                body = JSON.stringify({
                    raw_prompt: projectDescription.trim(),
                    project_type: projectType,
                    ...(selectedThemeId ? { theme_id: selectedThemeId } : {}),
                });
            }

            const response = await fetch(`${API_URL}/api/projects/optimize-prompt/`, {
                method: 'POST',
                credentials: 'include',
                headers,
                body,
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
                const events = buffer.split('\n\n');
                buffer = events.pop() || '';
                for (const event of events) {
                    for (const line of event.split('\n')) {
                        if (!line.startsWith('data: ')) continue;
                        const jsonStr = line.slice(6).trim();
                        if (!jsonStr) continue;
                        try {
                            const parsed = JSON.parse(jsonStr);
                            if (parsed.token) setOptimizedContent((p) => p + parsed.token);
                            else if (parsed.error) setError(parsed.error);
                        } catch {}
                    }
                }
            }
            setOptimizeDone(true);
        } catch (err: any) {
            if (err.name === 'AbortError') return;
            setError(err.message || 'Failed to optimize. Please try again.');
            setOptimizeMode(false);
        } finally {
            setIsOptimizing(false);
            abortControllerRef.current = null;
        }
    };

    const handleUseOptimized = () => {
        setProjectDescription(optimizedContent);
        setOptimizeMode(false);
        setOptimizedContent('');
        setOptimizeDone(false);
    };

    const handleDiscardOptimized = () => {
        abortControllerRef.current?.abort();
        setOptimizeMode(false);
        setOptimizedContent('');
        setOptimizeDone(false);
        setIsOptimizing(false);
    };

    const handleCreateWithDesc = async (desc: string) => {
        if (!projectName.trim() || !desc.trim()) return;
        if (isDataProject && !dataFile) {
            setError('Please upload a spreadsheet file before creating this project.');
            return;
        }
        setIsLoading(true);
        setError('');
        try {
            let response;
            if (referenceImages.length > 0 || dataFile) {
                // Multipart FormData when images or data file attached
                const formData = new FormData();
                formData.append('name', projectName.trim());
                formData.append('description', desc.trim());
                formData.append('project_type', projectType);
                if (selectedThemeId) formData.append('theme_id', selectedThemeId);
                if (Object.keys(themeConfig).length > 0) {
                    formData.append('theme_config', JSON.stringify(themeConfig));
                }
                for (const img of referenceImages) {
                    formData.append('reference_images', img);
                }
                if (dataFile) {
                    formData.append('data_source_file', dataFile);
                }
                if (dataSchema) {
                    formData.append('data_schema', JSON.stringify(dataSchema));
                }
                response = await axiosInstance.post('/api/projects/', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
            } else {
                response = await axiosInstance.post('/api/projects/', {
                    name: projectName.trim(),
                    description: desc.trim(),
                    project_type: projectType,
                    theme_id: selectedThemeId,
                    ...(Object.keys(themeConfig).length > 0 && { theme_config: themeConfig }),
                    skip_agent: false,
                });
            }
            if (response.data?.id) router.push(`/setup/${response.data.id}`);
        } catch (err: any) {
            setError(err.response?.data?.detail || err.response?.data?.message || 'Failed to create project');
        } finally {
            setIsLoading(false);
        }
    };

    const isBusy = isLoading || isOptimizing;
    const isValid = projectName.trim().length > 0 && projectDescription.trim().length > 0 && (!isDataProject || !!dataFile);

    const selectedTheme = THEMES.find((t) => t.id === selectedThemeId) ?? null;

    const handleThemeFromModal = (themeId: string, overrides?: Record<string, string>) => {
        setSelectedThemeId(themeId);
        setThemeConfig(overrides || {});
    };

    // ─────────────────────────────────────────────────────────────────────────────
    // EDITOR MODE — full-viewport split pane
    // ─────────────────────────────────────────────────────────────────────────────
    if (optimizeMode) {
        const canCreate = projectName.trim().length > 0 && (optimizedContent.trim().length > 0 || projectDescription.trim().length > 0);

        return (
            <div className="h-screen flex flex-col bg-[#0a0a0a] overflow-hidden">

                {/* ── Editor top bar ── */}
                <div className="h-11 flex-shrink-0 flex items-center justify-between px-4 border-b border-[#161616] bg-[#0c0c0c]">
                    {/* Left: back */}
                    <div className="flex items-center gap-3">
                        <button
                            onClick={handleDiscardOptimized}
                            title="Close editor"
                            className="flex items-center gap-1.5 text-[#444] hover:text-white transition-colors"
                        >
                            <ArrowLeftIcon className="w-3.5 h-3.5" />
                            <span className="text-[11px]">Back</span>
                        </button>
                        <div className="h-4 w-px bg-[#1e1e1e]" />
                        <span className="text-[11px] text-[#333] truncate max-w-[200px]">
                            {projectName || 'New Project'}
                        </span>
                        {selectedTheme && (
                            <>
                                <div className="h-4 w-px bg-[#1e1e1e]" />
                                <span className="flex items-center gap-1.5 text-[10px] text-[#444]">
                                    <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: selectedTheme.cssVariables.dark['--primary'] }} />
                                    {selectedTheme.name}
                                    {Object.keys(themeConfig).length > 0 && (
                                        <span className="text-[8px] font-semibold text-purple-400 bg-purple-500/10 border border-purple-500/20 px-1.5 py-0.5 rounded uppercase tracking-wider">
                                            Customized
                                        </span>
                                    )}
                                </span>
                            </>
                        )}
                    </div>

                    {/* Right: status + actions */}
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                        {error && (
                            <span className="text-[10px] text-red-400 bg-red-500/10 border border-red-500/20 px-2 py-1 rounded-md">
                                {error}
                            </span>
                        )}
                        {isOptimizing ? (
                            <span className="flex items-center gap-1.5 text-[10px] text-purple-400 bg-purple-500/[0.08] border border-purple-500/15 px-2 py-1 rounded-md">
                                <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse flex-shrink-0" />
                                Generating
                            </span>
                        ) : optimizeDone ? (
                            <span className="flex items-center gap-1 text-[10px] text-emerald-400 bg-emerald-500/[0.06] border border-emerald-500/15 px-2 py-1 rounded-md">
                                <CheckIcon className="w-2.5 h-2.5" />
                                Ready
                            </span>
                        ) : null}

                        <button
                            onClick={handleDiscardOptimized}
                            className="flex items-center gap-1 text-[11px] text-[#555] hover:text-[#aaa] hover:bg-[#161616] transition-all px-2.5 py-1.5 rounded-lg"
                        >
                            <XMarkIcon className="w-3 h-3" />
                            {isOptimizing ? 'Stop' : 'Discard'}
                        </button>

                        {optimizeDone && (
                            <button
                                onClick={handleUseOptimized}
                                className="flex items-center gap-1.5 text-[11px] text-purple-300 font-medium px-2.5 py-1.5 rounded-lg bg-purple-600/15 hover:bg-purple-600/25 border border-purple-500/20 transition-all"
                            >
                                <CheckIcon className="w-3 h-3" />
                                Use this
                            </button>
                        )}

                        <div className="h-4 w-px bg-[#1e1e1e] mx-1" />

                        <button
                            onClick={() => handleCreateWithDesc(optimizeDone ? optimizedContent : projectDescription)}
                            disabled={!canCreate || isBusy}
                            className="flex items-center gap-1.5 text-[11px] font-medium px-3 py-1.5 rounded-lg bg-[#296AED] hover:bg-[#2060d8] text-white disabled:bg-[#296AED]/20 disabled:text-white/25 disabled:cursor-not-allowed transition-all"
                        >
                            {isLoading ? (
                                <svg className="animate-spin w-3 h-3 flex-shrink-0" viewBox="0 0 24 24" fill="none">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                </svg>
                            ) : (
                                <ArrowRightIcon className="w-3 h-3 flex-shrink-0" />
                            )}
                            {isLoading ? 'Creating…' : 'Create Project'}
                        </button>
                    </div>
                </div>

                {/* ── Editor panes ── */}
                <div className="flex-1 flex min-h-0">

                    {/* Left pane — full project details */}
                    <div className="w-[42%] flex flex-col border-r border-[#161616]">
                        {/* Pane tab */}
                        <div className="h-8 flex-shrink-0 flex items-center gap-2 px-5 border-b border-[#161616] bg-[#0d0d0d]">
                            <div className="w-2 h-2 rounded-full bg-[#2a2a2a] flex-shrink-0" />
                            <span className="text-[11px] text-[#444] select-none font-medium">project-details</span>
                            <span className="text-[9px] text-[#2a2a2a] bg-[#111] px-1.5 py-0.5 rounded font-mono tracking-wide">editable</span>
                        </div>

                        {/* ── Project Name ── */}
                        <div className="flex-shrink-0 px-7 pt-6 pb-5 border-b border-[#111]">
                            <label className="block text-[9px] font-semibold text-[#333] uppercase tracking-[0.14em] mb-3">
                                Project Name
                            </label>
                            <input
                                value={projectName}
                                onChange={(e) => setProjectName(e.target.value)}
                                placeholder="Give your project a name…"
                                maxLength={80}
                                disabled={isLoading}
                                className="w-full bg-transparent text-white text-[18px] font-semibold outline-none placeholder:text-[#222] border-b border-[#1a1a1a] focus:border-[#2a2a2a] transition-colors pb-2 disabled:opacity-50"
                            />
                        </div>

                        {/* ── Project Type ── */}
                        <div className="flex-shrink-0 px-7 py-5 border-b border-[#111]">
                            <label className="block text-[9px] font-semibold text-[#333] uppercase tracking-[0.14em] mb-3">
                                Project Type
                            </label>
                            <div className="flex flex-wrap gap-2">
                                {PROJECT_TYPES.map((type) => {
                                    const Icon = type.icon;
                                    const selected = projectType === type.value;
                                    return (
                                        <button
                                            key={type.value}
                                            type="button"
                                            onClick={() => setProjectType(type.value)}
                                            disabled={isLoading}
                                            className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-[11px] font-medium transition-all ${
                                                selected
                                                    ? 'border-[#296AED]/40 bg-[#296AED]/[0.07] text-white'
                                                    : 'border-[#1a1a1a] bg-[#0e0e0e] text-[#444] hover:border-[#222] hover:text-[#666]'
                                            } disabled:opacity-50`}
                                        >
                                            <Icon className={`w-3.5 h-3.5 flex-shrink-0 ${selected ? 'text-[#296AED]' : 'text-[#333]'}`} />
                                            {type.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* ── Original description (fills rest) ── */}
                        <div className="flex-1 flex flex-col min-h-0">
                            <div className="flex-shrink-0 flex items-center justify-between px-7 pt-5 pb-3">
                                <label className="text-[9px] font-semibold text-[#333] uppercase tracking-[0.14em]">
                                    Your Idea
                                </label>
                                <span className="text-[10px] text-[#222] tabular-nums">
                                    {projectDescription.length > 0 ? `${projectDescription.length} chars` : ''}
                                </span>
                            </div>
                            <textarea
                                value={projectDescription}
                                onChange={(e) => setProjectDescription(e.target.value)}
                                disabled={isLoading}
                                spellCheck={false}
                                placeholder="Your raw idea lives here…"
                                className="flex-1 min-h-0 w-full resize-none bg-transparent text-[#555] hover:text-[#666] focus:text-[#777] text-[13px] leading-[1.85] outline-none px-7 pb-6 placeholder:text-[#222] transition-colors disabled:opacity-40"
                            />
                        </div>

                        {/* Reference images strip (optimizer pane) */}
                        {referenceImages.length > 0 && (
                            <div className="flex-shrink-0 px-7 py-3 border-t border-[#111]">
                                <span className="block text-[9px] font-semibold text-[#333] uppercase tracking-[0.14em] mb-2">
                                    Reference Images
                                </span>
                                <div className="flex gap-2 overflow-x-auto">
                                    {referenceImages.map((file, idx) => (
                                        <img
                                            key={`${file.name}-${idx}`}
                                            src={URL.createObjectURL(file)}
                                            alt={file.name}
                                            className="w-14 h-14 rounded-lg object-cover border border-[#1a1a1a] flex-shrink-0"
                                            onLoad={(e) => URL.revokeObjectURL((e.target as HTMLImageElement).src)}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Right pane — AI specification */}
                    <div className="flex-1 flex flex-col min-w-0">
                        {/* Pane tab */}
                        <div className="h-8 flex-shrink-0 flex items-center gap-2 px-5 border-b border-[#161616] bg-[#0d0d0d]">
                            {isOptimizing ? (
                                <div className="w-2 h-2 rounded-full bg-purple-500/70 animate-pulse flex-shrink-0" />
                            ) : optimizeDone ? (
                                <div className="w-2 h-2 rounded-full bg-emerald-500/70 flex-shrink-0" />
                            ) : (
                                <div className="w-2 h-2 rounded-full bg-[#222] flex-shrink-0" />
                            )}
                            <span className={`text-[11px] select-none font-medium ${optimizeDone ? 'text-[#555]' : 'text-[#444]'}`}>
                                ai-specification
                            </span>
                            <span className="text-[9px] text-[#2a2a2a] bg-[#111] px-1.5 py-0.5 rounded font-mono tracking-wide">generated</span>
                            <span className="ml-auto text-[10px] text-[#222] tabular-nums">
                                {optimizedContent.length > 0 ? `${optimizedContent.length} chars` : ''}
                            </span>
                        </div>

                        {/* Editor area */}
                        <textarea
                            ref={optimizedTextareaRef}
                            value={optimizedContent}
                            onChange={(e) => setOptimizedContent(e.target.value)}
                            readOnly={isOptimizing}
                            spellCheck={false}
                            className={`flex-1 min-h-0 w-full resize-none bg-transparent text-[13px] leading-[1.85] outline-none px-8 py-6 transition-colors ${
                                isOptimizing ? 'text-white/60' : 'text-[#d0d0d0] hover:text-white focus:text-white'
                            }`}
                        />

                        {/* Action footer — appears when generation is done */}
                        {optimizeDone && !isOptimizing && (
                            <div className="flex-shrink-0 flex items-center gap-2 px-5 py-3 border-t border-[#161616] bg-[#0c0c0c]">
                                <button
                                    onClick={handleDiscardOptimized}
                                    className="text-[11px] text-[#444] hover:text-[#888] transition-colors px-3 py-1.5 rounded-lg hover:bg-[#141414]"
                                >
                                    Discard
                                </button>
                                <button
                                    onClick={handleUseOptimized}
                                    className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl bg-purple-600/15 hover:bg-purple-600/25 border border-purple-500/20 hover:border-purple-500/35 text-purple-300 text-[12px] font-medium transition-all"
                                >
                                    <CheckIcon className="w-3.5 h-3.5" />
                                    Use this description
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // NORMAL MODE — centered creation form + styles modal
    // ─────────────────────────────────────────────────────────────────────────────
    return (
        <div className="min-h-screen bg-[#0a0a0a] relative">
            <div
                className="absolute inset-0 pointer-events-none"
                style={{
                    background: 'radial-gradient(70% 60% at 50% 110%, rgba(41, 106, 237, 0.07) 0%, transparent 100%)',
                }}
            />

            <div className="relative z-10 max-w-3xl mx-auto px-8 py-10">
                {/* Back */}
                <button
                    onClick={() => router.back()}
                    className="group flex items-center gap-1.5 text-[#444] hover:text-white transition-colors text-sm mb-14"
                >
                    <ArrowLeftIcon className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
                    Back
                </button>

                <div className="mb-10">
                    <h1 className="text-[22px] font-semibold text-white tracking-tight">New Project</h1>
                    <p className="text-[#444] text-[13px] mt-1.5">Name your project and describe what you want to build.</p>
                </div>

                {error && (
                    <div className="mb-8 px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-[13px]">
                        {error}
                    </div>
                )}

                {/* Project Name */}
                <div className="mb-10">
                    <label className="block text-[10px] font-semibold text-[#444] uppercase tracking-[0.12em] mb-4">
                        Project Name
                    </label>
                    <input
                        ref={nameInputRef}
                        type="text"
                        value={projectName}
                        onChange={(e) => setProjectName(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter' && isValid && !isBusy) handleCreateWithDesc(projectDescription); }}
                        placeholder="Give your project a name…"
                        maxLength={80}
                        disabled={isBusy}
                        className="w-full bg-transparent text-white text-[22px] font-medium outline-none placeholder:text-[#2a2a2a] border-b border-[#1e1e1e] focus:border-[#333] transition-colors pb-3 disabled:opacity-50"
                    />
                </div>

                {/* Project Type */}
                <div className="mb-10">
                    <label className="block text-[10px] font-semibold text-[#444] uppercase tracking-[0.12em] mb-4">
                        Project Type
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                        {PROJECT_TYPES.map((type) => {
                            const Icon = type.icon;
                            const selected = projectType === type.value;
                            return (
                                <button
                                    key={type.value}
                                    type="button"
                                    onClick={() => setProjectType(type.value)}
                                    disabled={isBusy}
                                    className={`relative p-5 rounded-xl border text-left transition-all duration-150 ${
                                        selected
                                            ? 'border-[#296AED]/60 bg-[#296AED]/[0.06]'
                                            : 'border-[#1a1a1a] bg-[#0f0f0f] hover:border-[#252525] hover:bg-[#111]'
                                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                                >
                                    {type.badge && (
                                        <span className="absolute top-3.5 right-3.5 text-[10px] text-[#296AED]/80 font-medium bg-[#296AED]/10 px-2 py-0.5 rounded-full">
                                            {type.badge}
                                        </span>
                                    )}
                                    <Icon className={`w-5 h-5 mb-3.5 ${selected ? 'text-[#296AED]' : 'text-[#3a3a3a]'}`} />
                                    <div className={`text-[13px] font-semibold mb-1 ${selected ? 'text-white' : 'text-[#888]'}`}>
                                        {type.label}
                                    </div>
                                    <div className="text-[11px] text-[#3a3a3a] leading-snug">{type.description}</div>
                                    {selected && (
                                        <div className="absolute inset-0 rounded-xl ring-1 ring-[#296AED]/30 pointer-events-none" />
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Data Source — for data_visualizer and slides */}
                {isDataProject && (
                    <div className="mb-10">
                        <div className="flex items-center gap-3 mb-4">
                            <label className="text-[10px] font-semibold text-[#444] uppercase tracking-[0.12em]">
                                Data Source
                            </label>
                            <span className="text-[10px] text-[#2a2a2a]">Optional</span>
                        </div>

                        <input
                            ref={dataInputRef}
                            type="file"
                            accept=".xlsx,.xls,.csv,.tsv"
                            className="hidden"
                            onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleDataFile(file);
                                e.target.value = '';
                            }}
                        />

                        {!dataFile ? (
                            <div
                                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                                onDragLeave={() => setIsDragging(false)}
                                onDrop={handleDataFileDrop}
                                onClick={() => dataInputRef.current?.click()}
                                className={`flex flex-col items-center justify-center gap-3 py-10 rounded-xl border border-dashed cursor-pointer transition-all duration-200 ${
                                    isDragging
                                        ? 'border-[#296AED]/60 bg-[#296AED]/[0.04]'
                                        : 'border-[#1e1e1e] bg-[#0d0d0d] hover:border-[#333] hover:bg-[#111]'
                                }`}
                            >
                                <ArrowUpTrayIcon className={`w-6 h-6 transition-colors ${isDragging ? 'text-[#296AED]' : 'text-[#333]'}`} />
                                <div className="text-center">
                                    <span className={`block text-[13px] font-medium transition-colors ${isDragging ? 'text-white' : 'text-[#555]'}`}>
                                        Drop your data file here
                                    </span>
                                    <span className="block text-[11px] text-[#333] mt-1">or click to browse</span>
                                </div>
                                <div className="flex gap-2 mt-1">
                                    {['.xlsx', '.csv', '.tsv'].map(ext => (
                                        <span key={ext} className="text-[10px] text-[#333] bg-[#111] border border-[#1a1a1a] px-2 py-0.5 rounded-full">
                                            {ext}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <div className="rounded-xl border border-[#1a1a1a] bg-[#0d0d0d] overflow-hidden">
                                {/* File info header */}
                                <div className="flex items-center justify-between px-4 py-3 border-b border-[#141414]">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <TableCellsIcon className="w-4 h-4 text-[#296AED] flex-shrink-0" />
                                        <span className="text-[13px] text-white font-medium truncate">{dataFile.name}</span>
                                        <span className="text-[11px] text-[#444] flex-shrink-0">{formatFileSize(dataFile.size)}</span>
                                    </div>
                                    <button
                                        onClick={handleRemoveDataFile}
                                        disabled={isBusy}
                                        className="text-[#333] hover:text-[#888] transition-colors flex-shrink-0 p-1 rounded hover:bg-[#1a1a1a] disabled:opacity-30"
                                    >
                                        <XMarkIcon className="w-3.5 h-3.5" />
                                    </button>
                                </div>

                                {/* Schema preview or loading */}
                                {isUploadingData ? (
                                    <div className="flex items-center gap-3 px-4 py-6">
                                        <svg className="animate-spin w-4 h-4 text-[#296AED]" viewBox="0 0 24 24" fill="none">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                        </svg>
                                        <span className="text-[12px] text-[#555]">Analyzing data structure…</span>
                                    </div>
                                ) : dataSchema ? (
                                    <div className="px-4 py-3">
                                        <div className="flex items-center gap-4 text-[11px] text-[#444] mb-3">
                                            <span>{dataSchema.total_sheets} sheet{dataSchema.total_sheets !== 1 ? 's' : ''}</span>
                                            <span className="text-[#222]">·</span>
                                            <span>{dataSchema.total_rows.toLocaleString()} rows</span>
                                        </div>
                                        <div className="space-y-3">
                                            {dataSchema.sheets.map((sheet) => (
                                                <div key={sheet.name}>
                                                    {dataSchema.total_sheets > 1 && (
                                                        <span className="block text-[11px] text-[#555] font-medium mb-1.5">{sheet.name}</span>
                                                    )}
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {sheet.columns.map((col) => (
                                                            <span
                                                                key={col.name}
                                                                className="inline-flex items-center gap-1.5 text-[10px] px-2 py-1 rounded-md bg-[#111] border border-[#1a1a1a] text-[#555]"
                                                            >
                                                                <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                                                                    col.inferred_type === 'number' ? 'bg-emerald-400' :
                                                                    col.inferred_type === 'date' ? 'bg-amber-400' :
                                                                    col.inferred_type === 'boolean' ? 'bg-purple-400' :
                                                                    col.inferred_type === 'category' ? 'bg-rose-400' :
                                                                    'bg-blue-400'
                                                                }`} />
                                                                {col.name}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ) : null}
                            </div>
                        )}

                        <p className="text-[11px] text-[#2a2a2a] mt-2">
                            Upload a spreadsheet and the AI will create {projectType === 'slides' ? 'a presentation' : 'interactive visualizations'} from your data.
                        </p>
                    </div>
                )}

                {/* Starting Theme — inline tag or button */}
                <div className="mb-10">
                    <div className="flex items-center gap-3 mb-4">
                        <label className="text-[10px] font-semibold text-[#444] uppercase tracking-[0.12em]">
                            Starting Theme
                        </label>
                        {selectedTheme ? (
                            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#111] border border-[#1e1e1e]">
                                <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: selectedTheme.cssVariables.dark['--primary'] }} />
                                <span className="text-[11px] text-white font-medium">{selectedTheme.name}</span>
                                <span className="text-[9px] text-[#444]">{selectedTheme.fonts[0]}</span>
                                {Object.keys(themeConfig).length > 0 && (
                                    <span className="text-[7px] font-semibold text-purple-400 bg-purple-500/10 border border-purple-500/20 px-1 py-0.5 rounded uppercase tracking-wider">
                                        Customized
                                    </span>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setStylesModalOpen(true)}
                                    disabled={isBusy}
                                    className="text-[9px] text-[#555] hover:text-white transition-colors px-1.5 py-0.5 rounded hover:bg-[#1a1a1a] disabled:opacity-30"
                                >
                                    Edit
                                </button>
                                <button
                                    type="button"
                                    onClick={() => { setSelectedThemeId(''); setThemeConfig({}); }}
                                    disabled={isBusy}
                                    className="text-[#333] hover:text-[#888] transition-colors disabled:opacity-30"
                                >
                                    <XMarkIcon className="w-3 h-3" />
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setStylesModalOpen(true)}
                                disabled={isBusy}
                                className="group flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all bg-[#111] border border-[#222] text-[#555] hover:text-white hover:border-[#444] hover:bg-[#161616] disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                                <svg className="w-3 h-3 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                                    <path d="M15.98 1.804a1 1 0 00-1.96 0l-.24 1.192a1 1 0 01-.784.785l-1.192.238a1 1 0 000 1.962l1.192.238a1 1 0 01.785.785l.238 1.192a1 1 0 001.962 0l.238-1.192a1 1 0 01.785-.785l1.192-.238a1 1 0 000-1.962l-1.192-.238a1 1 0 01-.785-.785l-.238-1.192zM6.949 5.684a1 1 0 00-1.898 0l-.683 2.051a1 1 0 01-.633.633l-2.051.683a1 1 0 000 1.898l2.051.683a1 1 0 01.633.633l.683 2.051a1 1 0 001.898 0l.683-2.051a1 1 0 01.633-.633l2.051-.683a1 1 0 000-1.898l-2.051-.683a1 1 0 01-.633-.633L6.95 5.684zM13.949 13.684a1 1 0 00-1.898 0l-.184.551a1 1 0 01-.632.633l-.551.183a1 1 0 000 1.898l.551.183a1 1 0 01.633.633l.183.551a1 1 0 001.898 0l.184-.551a1 1 0 01.632-.633l.551-.183a1 1 0 000-1.898l-.551-.184a1 1 0 01-.633-.632l-.183-.551z" />
                                </svg>
                                Choose Theme
                            </button>
                        )}
                    </div>
                </div>

                {/* Description */}
                <div className="mb-10">
                    <div className="flex items-center justify-between mb-4">
                        <label className="text-[10px] font-semibold text-[#444] uppercase tracking-[0.12em]">
                            Description
                        </label>
                        <button
                            type="button"
                            onClick={handleOptimize}
                            disabled={!projectDescription.trim() || isBusy}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all bg-[#111] border border-[#222] text-[#555] hover:text-purple-300 hover:border-purple-500/30 hover:bg-purple-500/[0.04] disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:text-[#555] disabled:hover:border-[#222] disabled:hover:bg-[#111]"
                        >
                            <SparklesIcon className="w-3 h-3 flex-shrink-0" />
                            Optimize with AI
                        </button>
                    </div>
                    <textarea
                        value={projectDescription}
                        onChange={(e) => setProjectDescription(e.target.value)}
                        placeholder="Describe what you want to build. The more detail you give, the better the AI understands your vision."
                        rows={10}
                        disabled={isLoading}
                        className="w-full px-4 py-4 rounded-xl bg-[#0d0d0d] border border-[#1a1a1a] text-white text-[13px] leading-relaxed outline-none transition-all resize-none placeholder:text-[#2a2a2a] focus:border-[#252525] disabled:opacity-50"
                    />
                    <div className="flex items-center justify-between mt-2">
                        <p className="text-[11px] text-[#333]">
                            Tip: Write a rough idea, then click &quot;Optimize with AI&quot; to expand it.
                        </p>
                        <span className="text-[11px] text-[#2a2a2a]">
                            {projectDescription.length > 0 ? `${projectDescription.length} chars` : ''}
                        </span>
                    </div>
                </div>

                {/* Reference Images */}
                <div className="mb-10">
                    <div className="flex items-center gap-3 mb-4">
                        <label className="text-[10px] font-semibold text-[#444] uppercase tracking-[0.12em]">
                            Reference Images
                        </label>
                        <span className="text-[10px] text-[#2a2a2a]">Optional</span>
                    </div>
                    <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                            if (e.target.files) {
                                const files = Array.from(e.target.files).filter(
                                    f => f.size <= 10 * 1024 * 1024
                                );
                                setReferenceImages(prev => [...prev, ...files].slice(0, 5));
                            }
                            e.target.value = '';
                        }}
                    />
                    {referenceImages.length > 0 ? (
                        <div className="flex flex-wrap gap-3">
                            {referenceImages.map((file, idx) => (
                                <div key={`${file.name}-${idx}`} className="relative group">
                                    <img
                                        src={URL.createObjectURL(file)}
                                        alt={file.name}
                                        className="w-20 h-20 rounded-xl object-cover border border-[#1e1e1e]"
                                        onLoad={(e) => URL.revokeObjectURL((e.target as HTMLImageElement).src)}
                                    />
                                    <button
                                        onClick={() => setReferenceImages(prev => prev.filter((_, i) => i !== idx))}
                                        className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-[#222] hover:bg-red-600 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                                    >
                                        <XMarkIcon className="w-3 h-3 text-white" />
                                    </button>
                                </div>
                            ))}
                            {referenceImages.length < 5 && (
                                <button
                                    onClick={() => imageInputRef.current?.click()}
                                    disabled={isBusy}
                                    className="w-20 h-20 rounded-xl border border-dashed border-[#222] hover:border-[#444] flex items-center justify-center text-[#333] hover:text-[#666] transition-colors disabled:opacity-30"
                                >
                                    <span className="text-xl">+</span>
                                </button>
                            )}
                        </div>
                    ) : (
                        <button
                            onClick={() => imageInputRef.current?.click()}
                            disabled={isBusy}
                            className="flex items-center gap-2 px-4 py-3 rounded-xl border border-dashed border-[#1e1e1e] hover:border-[#333] text-[#333] hover:text-[#666] transition-colors text-[12px] disabled:opacity-30"
                        >
                            <PhotoIcon className="w-4 h-4" />
                            Upload screenshots or mockups
                        </button>
                    )}
                    <p className="text-[11px] text-[#2a2a2a] mt-2">
                        Add screenshots, wireframes, or design mockups. The AI will analyze them for layout and styling.
                    </p>
                </div>

                <div className="border-t border-[#141414] mb-8" />

                <div className="flex items-center justify-between">
                    <button
                        onClick={() => router.back()}
                        disabled={isBusy}
                        className="text-[13px] text-[#444] hover:text-white transition-colors disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={() => handleCreateWithDesc(projectDescription)}
                        disabled={!isValid || isBusy}
                        className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-[13px] font-medium bg-[#296AED] hover:bg-[#2060d8] text-white disabled:bg-[#296AED]/20 disabled:text-white/30 disabled:cursor-not-allowed transition-all duration-150"
                    >
                        {isLoading ? (
                            <>
                                <svg className="animate-spin w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24" fill="none">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                </svg>
                                Creating…
                            </>
                        ) : (
                            <>
                                Create Project
                                <ArrowRightIcon className="w-3.5 h-3.5" />
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* Styles Builder Modal */}
            <ThemeStylesModal
                isOpen={stylesModalOpen}
                selectedThemeId={selectedThemeId}
                initialOverrides={themeConfig}
                onSelect={handleThemeFromModal}
                onClose={() => setStylesModalOpen(false)}
            />
        </div>
    );
}
