'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { ChatMessage, ChatMessageAttachment } from '@/types/chat';
import { MarkdownRenderer } from './MarkdownRenderer';
import { cn } from '@/lib/utils';
import { ChevronDownIcon, ChevronRightIcon } from '@heroicons/react/24/solid';
import { API_URL } from '@/config/env';

interface MessageBubbleProps {
    message: ChatMessage;
}

const COLLAPSE_CHAR_THRESHOLD = 600;
const COLLAPSED_MAX_HEIGHT = 280;

const formatTimestamp = (dateStr?: string): string | null => {
    if (!dateStr) return null;
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return null;
    const day = date.getDate();
    const month = date.toLocaleString('en-US', { month: 'short' });
    const time = date.toLocaleString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
    return `${day} ${month}, ${time}`;
};

function CollapsibleUserBubble({ children, contentLength }: { children: React.ReactNode; contentLength: number }) {
    const innerRef = useRef<HTMLDivElement>(null);
    const [expanded, setExpanded] = useState(false);
    const [overflows, setOverflows] = useState(false);

    const candidate = contentLength > COLLAPSE_CHAR_THRESHOLD;

    useEffect(() => {
        if (!candidate || expanded) return;
        const el = innerRef.current;
        if (!el) return;
        const check = () => setOverflows(el.scrollHeight > COLLAPSED_MAX_HEIGHT + 20);
        check();
        const observer = new ResizeObserver(check);
        observer.observe(el);
        return () => observer.disconnect();
    }, [candidate, expanded]);

    const isCollapsed = candidate && !expanded && overflows;
    const showToggle = candidate && overflows;
    const toggle = useCallback(() => setExpanded(prev => !prev), []);

    return (
        <div className="relative">
            <div
                ref={innerRef}
                className="overflow-hidden transition-[max-height] duration-300 ease-in-out"
                style={{ maxHeight: isCollapsed ? `${COLLAPSED_MAX_HEIGHT}px` : 'none' }}
            >
                {children}
            </div>

            {isCollapsed && (
                <div className="absolute -bottom-3 -left-4 -right-4 h-28 bg-gradient-to-t from-indigo-600 via-indigo-600 to-transparent pointer-events-none rounded-b-2xl" />
            )}

            {showToggle && (
                <button
                    onClick={toggle}
                    className="flex items-center gap-1.5 text-[11px] font-medium text-white/80 hover:text-white transition-colors pt-1 relative z-10"
                >
                    <ChevronDownIcon
                        className={cn(
                            'w-3.5 h-3.5 transition-transform duration-200',
                            expanded && 'rotate-180'
                        )}
                    />
                    {expanded ? 'Show less' : 'Show more'}
                </button>
            )}
        </div>
    );
}

function getImageSrc(att: ChatMessageAttachment): string {
    if (att.previewUrl) return att.previewUrl;
    if (att.url) return `${API_URL}${att.url}`;
    return '';
}

function AttachmentGrid({ attachments }: { attachments: ChatMessageAttachment[] }) {
    const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

    // Escape key to close lightbox
    useEffect(() => {
        if (!lightboxUrl) return;
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setLightboxUrl(null);
        };
        document.addEventListener('keydown', handleKey);
        return () => document.removeEventListener('keydown', handleKey);
    }, [lightboxUrl]);

    if (!attachments || attachments.length === 0) return null;

    return (
        <>
            <div className={cn(
                'grid gap-1.5 mb-2',
                attachments.length === 1 ? 'grid-cols-1' : 'grid-cols-2',
            )}>
                {attachments.map((att, idx) => (
                    <button
                        key={att.id || `att-${idx}`}
                        onClick={() => setLightboxUrl(getImageSrc(att))}
                        className="relative overflow-hidden rounded-lg border border-white/10 hover:border-white/30 transition-colors group"
                    >
                        <img
                            src={getImageSrc(att)}
                            alt={att.filename}
                            className="w-full h-24 object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                            loading="lazy"
                        />
                    </button>
                ))}
            </div>

            {/* Lightbox */}
            {lightboxUrl && (
                <div
                    className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center z-50 cursor-pointer animate-in fade-in duration-150"
                    onClick={() => setLightboxUrl(null)}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Image preview"
                >
                    <img
                        src={lightboxUrl}
                        alt="Full size"
                        className="max-w-[90vw] max-h-[85vh] object-contain rounded-lg shadow-2xl animate-in zoom-in-95 duration-200"
                        onClick={(e) => e.stopPropagation()}
                    />
                    <button
                        onClick={() => setLightboxUrl(null)}
                        className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/70 hover:text-white transition-colors"
                        aria-label="Close preview"
                    >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>
            )}
        </>
    );
}

function ThinkingBubble({ message }: { message: ChatMessage }) {
    const [expanded, setExpanded] = useState(false);

    // Still streaming — show shimmer
    if (message.isStreaming) {
        return (
            <div className="mb-3 animate-in fade-in duration-300">
                <div className="relative overflow-hidden rounded-lg bg-white/[0.02] border border-white/[0.06] px-3 py-2.5">
                    <div className="flex items-center gap-2 text-xs text-zinc-500 mb-1.5">
                        <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500" />
                        </span>
                        Thinking...
                    </div>
                    <div
                        className="text-[13px] leading-relaxed text-zinc-500/60 line-clamp-3 select-none"
                        style={{
                            maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.6) 0%, transparent 100%)',
                            WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.6) 0%, transparent 100%)',
                        }}
                    >
                        {message.content}
                    </div>
                </div>
            </div>
        );
    }

    // Done thinking — collapsible
    return (
        <div className="mb-3 animate-in fade-in duration-200">
            <button
                onClick={() => setExpanded(prev => !prev)}
                className="group flex items-center gap-1.5 text-[12px] text-zinc-500 hover:text-zinc-400 transition-colors py-1"
            >
                <ChevronRightIcon
                    className={cn(
                        'w-3 h-3 text-zinc-600 transition-transform duration-200',
                        expanded && 'rotate-90'
                    )}
                />
                <span className="font-medium">Thought</span>
            </button>
            {expanded && (
                <div className="mt-1 ml-4.5 pl-3 border-l border-white/[0.06] text-[13px] text-zinc-500 leading-relaxed">
                    <MarkdownRenderer content={message.content} />
                </div>
            )}
        </div>
    );
}

export function MessageBubble({ message }: MessageBubbleProps) {
    const isUser = message.sender === 'user';
    const timestamp = formatTimestamp(message.created_at);

    // Thinking bubble (shimmer while streaming, collapsible when done)
    if (!isUser && (message.isThinking || (message.isStreaming && message.isThinking))) {
        return <ThinkingBubble message={message} />;
    }

    if (!isUser) {
        // Agent message: full markdown, no collapsing
        return (
            <div className="mb-4 animate-in fade-in duration-300">
                {message.attachments && message.attachments.length > 0 && (
                    <AttachmentGrid attachments={message.attachments} />
                )}
                <MarkdownRenderer content={message.content} />
                {message.isStreaming && (
                    <span className="inline-block w-[2px] h-[14px] bg-indigo-400 ml-[1px] align-middle animate-pulse" />
                )}
            </div>
        );
    }

    // User message: bubble with collapsible for long content
    return (
        <div className="flex flex-col items-end mb-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="max-w-[85%] px-4 py-3 rounded-2xl rounded-tr-sm bg-indigo-600/90 text-white text-sm leading-relaxed shadow-md border border-indigo-500/50">
                {message.attachments && message.attachments.length > 0 && (
                    <AttachmentGrid attachments={message.attachments} />
                )}
                <CollapsibleUserBubble contentLength={message.content.length}>
                    <div className="whitespace-pre-wrap font-sans">
                        {message.content}
                    </div>
                </CollapsibleUserBubble>
            </div>
            {timestamp && (
                <span className="text-[10px] text-zinc-500 mt-1.5 mr-1">
                    {timestamp}
                </span>
            )}
        </div>
    );
}
