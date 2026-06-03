'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { useEditorStore, useProjectStore } from '@/stores';
import { API_URL } from '@/config/env';
import {
    XMarkIcon,
    TrashIcon,
    ServerIcon,
    GlobeAltIcon,
    BoltIcon,
} from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import type { BottomPanelTab } from '@/types/editor';

/**
 * Semantic log colorizer.
 * Strips ANSI codes and applies colors based on log content patterns
 * (timestamps, HTTP methods, status codes, errors, paths, etc.)
 */
function colorizeLine(raw: string): { className: string; node: React.ReactNode } {
    // Strip ANSI escape codes
    const text = raw.replace(/\x1b\[[0-9;]*m/g, '');

    // Error lines — red
    if (/error|exception|traceback|fatal|panic/i.test(text) && !/\b200\b/.test(text)) {
        return { className: 'text-red-400', node: text };
    }
    // Warning lines — yellow
    if (/warn(ing)?|deprecat/i.test(text)) {
        return { className: 'text-yellow-400', node: text };
    }

    // Colorize inline patterns
    const parts: React.ReactNode[] = [];
    // Regex captures: [timestamp], HTTP method, status code, file paths, URLs, quoted strings
    const pattern = /(\[\d{2}\/\w{3}\/\d{4}\s[\d:]+\])|(\b(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b)|(\bHTTP\/[\d.]+"\s*)(\d{3})|(\b\d{3}\b)(?=\s)|("\/[^"]*"|'\/[^']*')|(\b\/\w[\w/.:-]*\b)|(Starting|Watching|Quit|Ready|System check|Performing)/g;
    let lastIdx = 0;
    let key = 0;
    let m: RegExpExecArray | null;

    while ((m = pattern.exec(text)) !== null) {
        // Push text before match
        if (m.index > lastIdx) {
            parts.push(text.slice(lastIdx, m.index));
        }
        lastIdx = pattern.lastIndex;

        if (m[1]) {
            // Timestamp — dim cyan
            parts.push(<span key={key++} className="text-cyan-600">{m[1]}</span>);
        } else if (m[2]) {
            // HTTP method — bold blue
            parts.push(<span key={key++} className="text-blue-400 font-bold">{m[2]}</span>);
        } else if (m[3] && m[4]) {
            // HTTP status with prefix
            const code = parseInt(m[4]);
            const color = code < 300 ? 'text-green-400' : code < 400 ? 'text-cyan-400' : code < 500 ? 'text-yellow-400' : 'text-red-400';
            parts.push(<span key={key++}>{m[3]}</span>);
            parts.push(<span key={key++} className={`${color} font-bold`}>{m[4]}</span>);
        } else if (m[5]) {
            // Standalone 3-digit status code
            const code = parseInt(m[5]);
            const color = code < 300 ? 'text-green-400' : code < 400 ? 'text-cyan-400' : code < 500 ? 'text-yellow-400' : 'text-red-400';
            parts.push(<span key={key++} className={`${color} font-bold`}>{m[5]}</span>);
        } else if (m[6]) {
            // Quoted URL path — green
            parts.push(<span key={key++} className="text-green-300">{m[6]}</span>);
        } else if (m[7]) {
            // File path — dim
            parts.push(<span key={key++} className="text-slate-400">{m[7]}</span>);
        } else if (m[8]) {
            // Django lifecycle keywords — purple
            parts.push(<span key={key++} className="text-purple-400">{m[8]}</span>);
        }
    }

    // Remaining text
    if (lastIdx < text.length) {
        parts.push(text.slice(lastIdx));
    }

    return { className: 'text-[#9da5b4]', node: parts.length > 0 ? parts : text };
}

const TABS: { id: BottomPanelTab; label: string; icon: typeof ServerIcon }[] = [
    { id: 'backend', label: 'Backend', icon: ServerIcon },
    { id: 'frontend', label: 'Frontend', icon: GlobeAltIcon },
];

const LogViewer = observer(({ target }: { target: BottomPanelTab }) => {
    const projectStore = useProjectStore();
    const projectId = projectStore.project?.id;
    const [lines, setLines] = useState<string[]>([]);
    const [connected, setConnected] = useState(false);
    const [restarting, setRestarting] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const eventSourceRef = useRef<EventSource | null>(null);
    const autoScrollRef = useRef(true);

    // Auto-scroll to bottom when new lines arrive
    useEffect(() => {
        if (autoScrollRef.current && containerRef.current) {
            containerRef.current.scrollTop = containerRef.current.scrollHeight;
        }
    }, [lines]);

    // Track if user scrolled up (disable auto-scroll)
    const handleScroll = useCallback(() => {
        if (!containerRef.current) return;
        const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
        autoScrollRef.current = scrollHeight - scrollTop - clientHeight < 40;
    }, []);

    // Connect to SSE log stream
    useEffect(() => {
        if (!projectId) return;

        const url = `${API_URL}/api/projects/${projectId}/logs/?target=${target}`;
        const es = new EventSource(url, { withCredentials: true });
        eventSourceRef.current = es;

        es.addEventListener('connected', () => {
            setConnected(true);
        });

        es.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.line !== undefined) {
                    setLines((prev) => {
                        const next = [...prev, data.line];
                        // Keep max 2000 lines to prevent memory issues
                        return next.length > 2000 ? next.slice(-1500) : next;
                    });
                }
            } catch {
                // ignore parse errors
            }
        };

        es.addEventListener('error', () => {
            setConnected(false);
        });

        es.onerror = () => {
            setConnected(false);
        };

        return () => {
            es.close();
            eventSourceRef.current = null;
        };
    }, [projectId, target]);

    const clearLogs = () => setLines([]);

    const handleRestart = useCallback(async () => {
        if (!projectId || restarting) return;
        setRestarting(true);
        try {
            await projectStore.restartFrontendServer(projectId);
            toast.success('Dev server is restarting...');
        } catch {
            toast.error('Failed to restart server');
        } finally {
            setTimeout(() => setRestarting(false), 3000);
        }
    }, [projectId, restarting, projectStore]);

    return (
        <div className="flex flex-col h-full">
            {/* Log actions bar */}
            <div className="flex items-center justify-between px-3 py-1 border-b border-[#2a2a2a]">
                <div className="flex items-center gap-2">
                    <div className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`} />
                    <span className="text-[11px] text-[#666]">
                        {connected ? 'Streaming' : 'Disconnected'}
                    </span>
                </div>
                <div className="flex items-center gap-1">
                    {target === 'frontend' && (
                        <button
                            onClick={handleRestart}
                            disabled={restarting}
                            className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] transition-colors ${
                                restarting
                                    ? 'text-amber-400/50 cursor-not-allowed'
                                    : 'text-[#666] hover:text-amber-400 hover:bg-amber-400/10'
                            }`}
                            title="Restart dev server"
                        >
                            <BoltIcon className={`w-3.5 h-3.5 ${restarting ? 'animate-pulse' : ''}`} />
                            <span>{restarting ? 'Restarting...' : 'Restart'}</span>
                        </button>
                    )}
                    <button
                        onClick={clearLogs}
                        className="p-1 text-[#666] hover:text-white rounded hover:bg-[#2a2a2a] transition-colors"
                        title="Clear logs"
                    >
                        <TrashIcon className="w-3.5 h-3.5" />
                    </button>
                </div>
            </div>

            {/* Log output */}
            <div
                ref={containerRef}
                onScroll={handleScroll}
                className="flex-1 overflow-auto p-2 font-mono text-[12px] leading-[1.6] text-[#ccc] select-text"
            >
                {lines.length === 0 ? (
                    <div className="text-[#555] italic">Waiting for logs...</div>
                ) : (
                    lines.map((line, i) => {
                        const { className, node } = colorizeLine(line);
                        return (
                            <div key={i} className={`whitespace-pre-wrap break-all hover:bg-[#1a1a1a] ${className}`}>
                                {node}
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
});

const BottomPanel = observer(() => {
    const editorStore = useEditorStore();
    const projectStore = useProjectStore();
    const isResizing = useRef(false);
    const startY = useRef(0);
    const startHeight = useRef(0);

    // Hide backend tab for frontend-only project types
    const isFrontendOnly = ['frontend_only', 'data_visualizer', 'slides'].includes(
        projectStore.project?.project_type || ''
    );
    const visibleTabs = isFrontendOnly ? TABS.filter(t => t.id !== 'backend') : TABS;

    // Auto-switch to frontend tab if current tab is backend but not available
    useEffect(() => {
        if (isFrontendOnly && editorStore.bottomPanelTab === 'backend') {
            editorStore.setBottomPanelTab('frontend');
        }
    }, [isFrontendOnly, editorStore]);

    // Resize handler
    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        isResizing.current = true;
        startY.current = e.clientY;
        startHeight.current = editorStore.bottomPanelHeight;

        const handleMouseMove = (e: MouseEvent) => {
            if (!isResizing.current) return;
            const delta = startY.current - e.clientY;
            editorStore.setBottomPanelHeight(startHeight.current + delta);
        };

        const handleMouseUp = () => {
            isResizing.current = false;
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        };

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
        document.body.style.cursor = 'row-resize';
        document.body.style.userSelect = 'none';
    }, [editorStore]);

    if (!editorStore.bottomPanelOpen) return null;

    return (
        <div
            className="bg-[#111] border-t border-[#2a2a2a] flex flex-col"
            style={{ height: editorStore.bottomPanelHeight }}
        >
            {/* Resize handle */}
            <div
                onMouseDown={handleMouseDown}
                className="h-1 cursor-row-resize hover:bg-blue-500/30 transition-colors shrink-0"
            />

            {/* Tab bar */}
            <div className="flex items-center justify-between px-2 shrink-0">
                <div className="flex items-center gap-1">
                    {visibleTabs.map((tab) => {
                        const Icon = tab.icon;
                        const isActive = editorStore.bottomPanelTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => editorStore.setBottomPanelTab(tab.id)}
                                className={`flex items-center gap-1.5 px-3 py-1.5 text-[12px] rounded-t transition-colors ${
                                    isActive
                                        ? 'text-white bg-[#1a1a1a] border-t border-x border-[#2a2a2a] border-b-0 -mb-px'
                                        : 'text-[#666] hover:text-[#999]'
                                }`}
                            >
                                <Icon className="w-3.5 h-3.5" />
                                {tab.label}
                            </button>
                        );
                    })}
                </div>
                <button
                    onClick={() => editorStore.toggleBottomPanel()}
                    className="p-1 text-[#666] hover:text-white rounded hover:bg-[#2a2a2a] transition-colors"
                    title="Close terminal"
                >
                    <XMarkIcon className="w-4 h-4" />
                </button>
            </div>

            {/* Log content */}
            <div className="flex-1 overflow-hidden bg-[#0d0d0d] rounded-tr">
                <LogViewer target={editorStore.bottomPanelTab} />
            </div>
        </div>
    );
});

export default BottomPanel;
