'use client';

import { useEffect, useRef, useMemo, useState, useCallback } from 'react';
import { observer } from 'mobx-react-lite';
import { useRouter } from 'next/navigation';
import { useChatStore, useProjectStore, useCanvasStore } from '@/stores';
// UI Components
import { MessageBubble, ActivityCard, ActivityErrorBoundary, TokenUsageWidget, BillingUsageBar, AgentStatusBar } from '@/components/chat';
import { billingStore } from '@/stores/BillingStore';
import { PaperAirplaneIcon, ChevronDownIcon, XMarkIcon, PaperClipIcon } from '@heroicons/react/24/solid';
import { Signal, WifiOff } from 'lucide-react';
import FocusTrap from 'focus-trap-react';
import { API_URL } from '@/config/env';
import { toast } from 'sonner';
import type { DrawingStroke } from '@/types/editor';

// Clarification Modal Component
const ClarificationModal = observer(({ chatStore }: { chatStore: ReturnType<typeof useChatStore> }) => {
    const [customInput, setCustomInput] = useState('');
    const clarification = chatStore.pendingClarification;

    if (!clarification) return null;

    const handleOptionClick = (option: { key: string; label: string; is_other?: boolean }) => {
        if (option.is_other) {
            // Focus the custom input instead
            return;
        }
        chatStore.answerClarification(option.label);
        setCustomInput('');
    };

    const handleCustomSubmit = () => {
        if (customInput.trim()) {
            chatStore.answerClarification(customInput.trim());
            setCustomInput('');
        }
    };

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <FocusTrap>
                <div role="dialog" aria-modal="true" aria-labelledby="modal-title" className="bg-[#1a1a1a] border border-zinc-700 rounded-xl max-w-md w-full shadow-2xl">
                    {/* Header */}
                    <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
                        <span id="modal-title" className="text-zinc-100 font-medium text-sm">Agent needs your input</span>
                        <button
                            onClick={() => chatStore.dismissClarification()}
                            className="text-zinc-500 hover:text-zinc-300 transition-colors"
                            aria-label="Dismiss clarification"
                        >
                            <XMarkIcon className="w-4 h-4" />
                        </button>
                    </div>

                    {/* Question */}
                    <div className="px-4 py-4">
                        <p className="text-zinc-200 text-sm leading-relaxed">{clarification.question}</p>
                    </div>

                    {/* Options */}
                    <div className="px-4 pb-4 space-y-2">
                        {clarification.options.map((option) => (
                            <button
                                key={option.key}
                                onClick={() => handleOptionClick(option)}
                                className={`w-full text-left px-4 py-3 rounded-lg border transition-all text-sm ${option.is_other
                                    ? 'border-dashed border-zinc-700 text-zinc-400 hover:border-zinc-500'
                                    : 'border-zinc-700 bg-zinc-800/50 text-zinc-200 hover:bg-zinc-700/50 hover:border-zinc-600'
                                    }`}
                                aria-label={`Select option ${option.key}: ${option.label}`}
                            >
                                <span className="font-medium text-blue-400 mr-2">{option.key}.</span>
                                {option.label}
                            </button>
                        ))}

                        {/* Custom Input */}
                        <div className="mt-3 pt-3 border-t border-zinc-800">
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    value={customInput}
                                    onChange={(e) => setCustomInput(e.target.value)}
                                    onKeyPress={(e) => e.key === 'Enter' && handleCustomSubmit()}
                                    placeholder="Or type your own answer..."
                                    className="flex-1 bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-500 outline-none focus:border-zinc-600"
                                    aria-label="Custom answer input"
                                />
                                <button
                                    onClick={handleCustomSubmit}
                                    disabled={!customInput.trim()}
                                    className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                    aria-label="Send custom answer"
                                >
                                    Send
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </FocusTrap>
        </div>
    );
});

// Leave Confirmation Modal - shown when navigating away while agent is working
const LeaveConfirmationModal = observer(({ chatStore }: { chatStore: ReturnType<typeof useChatStore> }) => {
    if (!chatStore.showLeaveModal) return null;

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div role="dialog" aria-modal="true" className="bg-[#1a1a1a] border border-zinc-700 rounded-xl max-w-sm w-full shadow-2xl animate-in fade-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="px-5 pt-5 pb-3">
                    <div className="flex items-center gap-2.5 mb-2">
                        <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center">
                            <span className="text-amber-400 text-sm">⚡</span>
                        </div>
                        <h3 className="text-zinc-100 font-medium text-sm">Agent is still working</h3>
                    </div>
                    <p className="text-zinc-400 text-xs leading-relaxed">
                        Your agent will continue running in the background. You can come back to check on progress anytime.
                    </p>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 px-5 pb-5 pt-2">
                    <button
                        onClick={() => chatStore.cancelLeave()}
                        className="flex-1 px-3 py-2 text-xs font-medium text-zinc-300 bg-zinc-800 hover:bg-zinc-700 rounded-lg transition-colors"
                    >
                        Stay here
                    </button>
                    <button
                        onClick={() => chatStore.confirmLeave()}
                        className="flex-1 px-3 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors"
                    >
                        Leave anyway
                    </button>
                </div>
            </div>
        </div>
    );
});

// Image upload constraints (outside component to avoid recreation)
const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const MAX_IMAGES = 5;
const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB

/** Render drawing strokes to a PNG blob for AI vision input */
async function renderStrokesToBlob(strokes: DrawingStroke[]): Promise<Blob | null> {
    if (strokes.length === 0) return null;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const stroke of strokes) {
        if (stroke.type === 'path' && stroke.points) {
            for (const pt of stroke.points) {
                minX = Math.min(minX, pt.x); minY = Math.min(minY, pt.y);
                maxX = Math.max(maxX, pt.x); maxY = Math.max(maxY, pt.y);
            }
        } else if (stroke.type === 'rect' && stroke.bounds) {
            const b = stroke.bounds;
            minX = Math.min(minX, b.x); minY = Math.min(minY, b.y);
            maxX = Math.max(maxX, b.x + b.w); maxY = Math.max(maxY, b.y + b.h);
        }
    }

    const padding = 40;
    const width = Math.max(200, maxX - minX + padding * 2);
    const height = Math.max(200, maxY - minY + padding * 2);

    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.translate(-minX + padding, -minY + padding);

    for (const stroke of strokes) {
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = stroke.lineWidth;
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';

        if (stroke.type === 'path' && stroke.points && stroke.points.length > 1) {
            ctx.beginPath();
            ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
            for (let i = 1; i < stroke.points.length; i++) {
                ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
            }
            ctx.stroke();
        } else if (stroke.type === 'rect' && stroke.bounds) {
            const b = stroke.bounds;
            ctx.strokeRect(b.x, b.y, b.w, b.h);
        }
    }

    return new Promise((resolve) => {
        canvas.toBlob((blob) => resolve(blob), 'image/png');
    });
}

const ChatPanel = observer(() => {
    const chatStore = useChatStore();
    const projectStore = useProjectStore();
    const canvasStore = useCanvasStore();
    const router = useRouter();
    const scrollRef = useRef<HTMLDivElement>(null);
    const bottomRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Image attachment state
    const [attachedImages, setAttachedImages] = useState<File[]>([]);
    const [isDraggingOver, setIsDraggingOver] = useState(false);

    const addImages = useCallback((files: FileList | File[]) => {
        const all = Array.from(files);
        const tooLarge = all.filter(f => f.size > MAX_IMAGE_SIZE);
        const validFiles = all.filter(f => ALLOWED_IMAGE_TYPES.includes(f.type) && f.size <= MAX_IMAGE_SIZE);

        if (tooLarge.length > 0) {
            toast.error(`Image too large. Maximum size is ${MAX_IMAGE_SIZE / (1024 * 1024)} MB.`);
        }
        setAttachedImages(prev => [...prev, ...validFiles].slice(0, MAX_IMAGES));
    }, []);

    const removeImage = useCallback((index: number) => {
        setAttachedImages(prev => prev.filter((_, i) => i !== index));
    }, []);

    // Stable preview URLs — created once per file, revoked on removal or unmount
    const previewUrls = useMemo(() => {
        return attachedImages.map(f => URL.createObjectURL(f));
    }, [attachedImages]);

    useEffect(() => {
        return () => { previewUrls.forEach(url => URL.revokeObjectURL(url)); };
    }, [previewUrls]);

    const autoResizeTextarea = useCallback(() => {
        const textarea = textareaRef.current;
        if (!textarea) return;
        textarea.style.height = 'auto';
        textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
    }, []);
    // SSE connection is managed by RightPanel (survives Chat/Edit tab switches)

    // 2. Hydrate history on mount or project switch
    useEffect(() => {
        const projectId = projectStore.project?.id;
        if (projectId) {
            // Synchronously clear stale data BEFORE async hydration
            // This prevents Project A's chat from flashing in Project B's panel
            chatStore.setCurrentProject(projectId);
            chatStore.hydrateFromServer(projectId);
            // Check if agent is paused
            chatStore.checkAgentStatus();
            // Clean up stale leave preference key
            localStorage.removeItem('agent-background-preference');
        }
    }, [projectStore.project?.id, chatStore]);

    // 3. Auto-scroll on new items and during token streaming
    const streamingCount = chatStore.streamingMessages.size;
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [chatStore.messages.length, chatStore.activities.size, chatStore.activePhase, streamingCount]);

    // 2d. Execute pending navigation
    useEffect(() => {
        if (chatStore.pendingNavigationUrl) {
            const url = chatStore.pendingNavigationUrl;
            chatStore.clearPendingNavigation();
            router.push(url);
        }
    }, [chatStore.pendingNavigationUrl, chatStore, router]);

    // 2e. Browser tab close/refresh guard — warn when agent is working
    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (chatStore.isAiWorking) {
                e.preventDefault();
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [chatStore.isAiWorking]);

    // Listen for sketch-prompt-to-chat events (from SketchPromptModal)
    useEffect(() => {
        const handler = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            if (detail?.prompt) {
                chatStore.setInputValue(detail.prompt);
            }
        };
        window.addEventListener('sketch-prompt-to-chat', handler);
        return () => window.removeEventListener('sketch-prompt-to-chat', handler);
    }, [chatStore]);

    // Listen for canvas-attach-image events (from CanvasImageElement context menu)
    useEffect(() => {
        const handler = async (e: Event) => {
            const detail = (e as CustomEvent).detail;
            if (!detail?.url || !detail?.filename) return;
            try {
                const response = await fetch(detail.url, { credentials: 'include' });
                const blob = await response.blob();
                const file = new File([blob], detail.filename, { type: blob.type });
                addImages([file]);
            } catch (err) {
                console.error('Failed to attach canvas image:', err);
            }
        };
        window.addEventListener('canvas-attach-image', handler);
        return () => window.removeEventListener('canvas-attach-image', handler);
    }, [addImages]);

    // Capture selected canvas elements (strokes + images) as File objects for multimodal send
    const captureSelectedCanvasElements = useCallback(async (): Promise<File[]> => {
        const files: File[] = [];
        const selectedElements = canvasStore.selectedCanvasElements;
        if (selectedElements.length === 0) return files;

        // Render selected strokes as a single PNG
        const selectedStrokes = canvasStore.drawingStrokes.filter(s =>
            selectedElements.some(e => e.type === 'stroke' && e.id === s.id)
        );
        if (selectedStrokes.length > 0) {
            const blob = await renderStrokesToBlob(selectedStrokes);
            if (blob) {
                files.push(new File([blob], 'canvas-sketch.png', { type: 'image/png' }));
            }
        }

        // Fetch selected canvas images
        const selectedImages = canvasStore.canvasImages.filter(img =>
            selectedElements.some(e => e.type === 'image' && e.id === img.id)
        );
        for (const img of selectedImages) {
            try {
                const response = await fetch(`${API_URL}${img.url}`, { credentials: 'include' });
                const blob = await response.blob();
                files.push(new File([blob], img.filename, { type: blob.type }));
            } catch (err) {
                console.error('Failed to fetch canvas image:', err);
            }
        }

        return files;
    }, [canvasStore]);

    // 5. User Actions
    const handleSend = async () => {
        const content = chatStore.inputValue.trim();

        // Capture selected canvas elements as image files
        const canvasFiles = await captureSelectedCanvasElements();
        const allImages = [...attachedImages, ...canvasFiles];

        if (!content && allImages.length === 0) return;

        if (allImages.length > 0) {
            chatStore.addUserMessageWithImages(content || '(canvas reference)', allImages);
            setAttachedImages([]);
            canvasStore.clearCanvasSelection();
        } else {
            chatStore.addUserMessage(content);
        }
        chatStore.setInputValue('');
    };

    // Drag-and-drop handlers for the input area
    const handleDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer.types.includes('Files')) {
            setIsDraggingOver(true);
        }
    }, []);

    const handleDragLeave = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOver(false);
    }, []);

    const handleDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOver(false);
        if (e.dataTransfer.files.length > 0) {
            addImages(e.dataTransfer.files);
        }
    }, [addImages]);


    // 4. Grouping Logic for Rendering
    const renderGroups = useMemo(() => {
        return chatStore.groupedTimelineItems.map((item, index) => {
            if (item.type === 'message') {
                return <MessageBubble key={item.message.id} message={item.message} />;
            }
            if (item.type === 'activity_card') {
                const key = item.activities[0]?.id || `phase-${index}`;
                return (
                    <ActivityErrorBoundary key={`boundary-${key}`}>
                        <ActivityCard
                            key={`card-${key}`}
                            phase={item.phase}
                            activities={item.activities}
                        />
                    </ActivityErrorBoundary>
                );
            }
            return null;
        });
    }, [chatStore.groupedTimelineItems]);

    return (
        <>
            {/* Clarification Modal - renders when agent needs user input */}
            <ClarificationModal chatStore={chatStore} />
            {/* Leave Confirmation Modal - shown when navigating away while agent is working */}
            <LeaveConfirmationModal chatStore={chatStore} />

            <div className="flex flex-col h-full bg-[#111] text-zinc-300 font-sans">
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800/50 bg-[#161616]">
                    <div className="flex items-center gap-2">
                        <div className="flex flex-col">
                            <span className="text-zinc-100 text-sm font-medium flex items-center gap-2">
                                {projectStore.project?.name || 'DeVerse Agent'}
                                <ChevronDownIcon className="w-3 h-3 text-zinc-500" />
                            </span>
                            <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
                                {chatStore.isConnected ? (
                                    <>
                                        <Signal size={10} className="text-emerald-500" />
                                        <span>Live Connection</span>
                                    </>
                                ) : (
                                    <>
                                        <WifiOff size={10} className="text-zinc-600" />
                                        <span>Disconnected</span>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <BillingUsageBar />
                        <TokenUsageWidget />
                    </div>
                </div>

                {/* Server Restart Banner */}
                {chatStore.isAgentPaused && chatStore.pausedReason === 'server_restart' && (
                    <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2.5 flex items-center gap-2 animate-in slide-in-from-top-2">
                        <div className="flex items-center gap-2 text-xs text-amber-400 flex-1">
                            <span className="text-base">⚠️</span>
                            <div className="flex flex-col gap-0.5">
                                <span className="font-medium">Server was restarted</span>
                                <span className="text-[10px] text-amber-400/80">
                                    Your work is saved. Click &quot;Resume Work&quot; below to continue from where you left off.
                                </span>
                            </div>
                        </div>
                        <button
                            onClick={() => chatStore.resumeAgent()}
                            className="text-[10px] px-2.5 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-white font-medium transition-colors whitespace-nowrap"
                        >
                            Resume Now
                        </button>
                    </div>
                )}

                {/* Credit Exhausted Banner */}
                {billingStore.creditExhausted && (
                    <div className="bg-red-500/10 border-b border-red-500/20 px-4 py-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs text-red-400">
                            <span>AI usage limit reached</span>
                        </div>
                        <button
                            onClick={() => billingStore.topup(9).then(() => billingStore.fetchStatus())}
                            className="text-[10px] px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium transition-colors"
                        >
                            Buy More Usage
                        </button>
                    </div>
                )}

                {/* Error Banner */}
                {chatStore.lastError && (
                    <div className="bg-red-500/10 border-b border-red-500/20 px-4 py-2 flex items-center justify-between animate-in slide-in-from-top-2">
                        <div className="flex items-center gap-2 text-xs text-red-400">
                            <span>⚠️</span>
                            <span>{chatStore.lastError.message}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => {
                                    chatStore.clearError();
                                    chatStore.addUserMessage('continue');
                                }}
                                className="text-[10px] px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-medium transition-colors"
                            >
                                Retry
                            </button>
                            <button onClick={() => chatStore.clearError()} className="text-red-400 hover:text-red-300">
                                <XMarkIcon className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                )}

                {/* Timeline Stream */}
                <div
                    ref={scrollRef}
                    className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar"
                >
                    {chatStore.isHydrating ? (
                        <div className="flex flex-col items-center justify-center h-full opacity-40">
                            <div className="w-6 h-6 border-2 border-zinc-700 border-t-indigo-500 rounded-full animate-spin mb-3" />
                            <p className="text-xs text-zinc-500">Loading conversation...</p>
                        </div>
                    ) : renderGroups.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full opacity-30 text-center px-8">
                            <PaperAirplaneIcon className="w-12 h-12 mb-4 rotate-[-45deg]" />
                            <p className="text-sm">Start a conversation to begin building.</p>
                        </div>
                    ) : (
                        renderGroups
                    )}
                    {/* Agent Status Bar — at bottom of timeline, scrolls with content */}
                    {chatStore.isAiWorking && !chatStore.isHydrating && <AgentStatusBar />}
                    <div ref={bottomRef} className="h-1" />
                </div>

                {/* Input Area */}
                <div className="relative bg-[#161616]">
                    {/* Top accent line */}
                    <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-indigo-500/40 to-transparent" />

                    <div className="p-3">
                        {/* Resume Button - shown only for server restart */}
                        {chatStore.isAgentPaused && chatStore.pausedReason === 'server_restart' && (
                            <div className="px-4 py-3">
                                <button
                                    onClick={() => chatStore.resumeAgent()}
                                    className="w-full px-4 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-medium text-sm transition-colors flex items-center justify-center gap-2"
                                >
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                    Resume Work
                                </button>
                                <p className="mt-2 text-xs text-zinc-500 text-center">
                                    Paused: server restart
                                </p>
                            </div>
                        )}
                        {/* Chat input - hidden only during server restart pause */}
                        {!(chatStore.isAgentPaused && chatStore.pausedReason === 'server_restart') && (
                            <div
                                className={`relative flex flex-col bg-[#1a1a1a] rounded-2xl border transition-all duration-200 focus-within:shadow-[0_0_0_1px_rgba(99,102,241,0.15)] ${
                                    isDraggingOver
                                        ? 'border-indigo-500 bg-indigo-500/5'
                                        : 'border-zinc-800 focus-within:border-indigo-500/50'
                                }`}
                                onDragOver={handleDragOver}
                                onDragLeave={handleDragLeave}
                                onDrop={handleDrop}
                            >
                                {/* Hidden file input */}
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/gif"
                                    multiple
                                    className="hidden"
                                    onChange={(e) => {
                                        if (e.target.files) addImages(e.target.files);
                                        e.target.value = ''; // Reset so same file can be re-selected
                                    }}
                                />

                                {/* Canvas selection reference tag */}
                                {canvasStore.canvasSelectionCount > 0 && (
                                    <div className="flex items-center px-3 pt-2.5 pb-1">
                                        <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-blue-500/10 border border-blue-500/20 rounded-lg">
                                            <svg className="w-3.5 h-3.5 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6z" />
                                            </svg>
                                            <span className="text-[11px] text-blue-400 font-medium">
                                                {canvasStore.canvasSelectionCount} element{canvasStore.canvasSelectionCount > 1 ? 's' : ''} selected
                                            </span>
                                            <button
                                                onClick={() => canvasStore.clearCanvasSelection()}
                                                className="text-blue-400/50 hover:text-white transition-colors"
                                            >
                                                <XMarkIcon className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Image preview strip */}
                                {attachedImages.length > 0 && (
                                    <div className="flex gap-2 px-3 pt-3 pb-1 overflow-x-auto custom-scrollbar">
                                        {attachedImages.map((file, idx) => (
                                            <div key={`${file.name}-${idx}`} className="relative group flex-shrink-0">
                                                <img
                                                    src={previewUrls[idx]}
                                                    alt={file.name}
                                                    className="w-14 h-14 rounded-lg object-cover border border-zinc-700"
                                                />
                                                <button
                                                    onClick={() => removeImage(idx)}
                                                    className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-zinc-700 hover:bg-red-600 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                                                    aria-label={`Remove ${file.name}`}
                                                >
                                                    <XMarkIcon className="w-2.5 h-2.5 text-white" />
                                                </button>
                                            </div>
                                        ))}
                                        {attachedImages.length < MAX_IMAGES && (
                                            <button
                                                onClick={() => fileInputRef.current?.click()}
                                                className="w-14 h-14 rounded-lg border border-dashed border-zinc-700 hover:border-zinc-500 flex items-center justify-center text-zinc-500 hover:text-zinc-400 transition-colors flex-shrink-0"
                                                aria-label="Add more images"
                                            >
                                                <span className="text-lg">+</span>
                                            </button>
                                        )}
                                    </div>
                                )}

                                {/* Drag overlay */}
                                {isDraggingOver && (
                                    <div className="absolute inset-0 rounded-2xl bg-indigo-500/10 border-2 border-dashed border-indigo-500/50 flex items-center justify-center z-10 pointer-events-none">
                                        <span className="text-xs text-indigo-400 font-medium">Drop images here</span>
                                    </div>
                                )}

                                <textarea
                                    ref={textareaRef}
                                    value={chatStore.inputValue}
                                    onChange={(e) => {
                                        chatStore.setInputValue(e.target.value);
                                        autoResizeTextarea();
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' && !e.shiftKey) {
                                            e.preventDefault();
                                            handleSend();
                                            // Reset height after send
                                            requestAnimationFrame(() => {
                                                if (textareaRef.current) {
                                                    textareaRef.current.style.height = 'auto';
                                                }
                                            });
                                        }
                                    }}
                                    placeholder={chatStore.isAiWorking ? 'Agent is working...' : 'It all starts here'}
                                    rows={1}
                                    className="w-full bg-transparent text-zinc-100 text-sm placeholder:text-zinc-500 resize-none outline-none px-4 pt-3 pb-2 max-h-[120px] overflow-y-auto custom-scrollbar"
                                    aria-label="Chat message input"
                                />
                                <div className="flex items-center justify-between px-3 pb-2.5">
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => fileInputRef.current?.click()}
                                            className="p-1 text-zinc-500 hover:text-zinc-300 transition-colors rounded"
                                            title="Attach images"
                                            aria-label="Attach images"
                                        >
                                            <PaperClipIcon className="w-4 h-4" />
                                        </button>
                                        <span className="text-[10px] text-zinc-600 select-none">
                                            {attachedImages.length > 0
                                                ? `${attachedImages.length} image${attachedImages.length > 1 ? 's' : ''}`
                                                : chatStore.inputValue.length > 0
                                                    ? `${chatStore.inputValue.length} chars`
                                                    : 'Shift+Enter for new line'}
                                        </span>
                                    </div>
                                    {chatStore.isAiWorking ? (
                                        <button
                                            onClick={() => chatStore.stopAgent()}
                                            className="px-3 py-1 text-xs font-medium text-zinc-300 bg-zinc-700 hover:bg-zinc-600 rounded-md transition-colors"
                                            aria-label="Stop agent"
                                        >
                                            stop
                                        </button>
                                    ) : (
                                        <button
                                            onClick={handleSend}
                                            disabled={!chatStore.inputValue.trim() && attachedImages.length === 0 && canvasStore.canvasSelectionCount === 0}
                                            className="px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-500 disabled:cursor-not-allowed rounded-lg transition-all duration-200"
                                            aria-label="Send message"
                                        >
                                            send
                                        </button>
                                    )}
                                </div>

                                {/* Bottom accent bar */}
                                <div className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-gradient-to-r from-indigo-500/0 via-indigo-500/30 to-indigo-500/0 opacity-0 transition-opacity duration-300 group-focus-within:opacity-100" style={{ opacity: chatStore.inputValue.length > 0 ? 1 : 0 }} />
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
});

export default ChatPanel;
