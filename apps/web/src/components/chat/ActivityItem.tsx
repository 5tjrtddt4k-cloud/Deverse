import { useEffect, useState } from 'react';
import { AgentActivity, ActivityStatus } from '@/types/chat';
import { cn } from '@/lib/utils';
import {
    CheckCircle2,
    XCircle,
    Loader2,
    Terminal,
    FileText,
    FolderOpen,
    Search,
    Brain,
    AlertTriangle,
    Pencil,
    Eye,
    MessageSquare,
    Play,
    Palette,
    ChevronRight,
    ChevronDown
} from 'lucide-react';

interface ActivityItemProps {
    activity: AgentActivity;
    isLast?: boolean;
}

// Icon mapping for different activity types
const getActivityIcon = (activityType: string) => {
    switch (activityType) {
        case 'run_bash': return <Terminal size={14} />;
        case 'write_file':
        case 'write_multiple_files':
            return <FileText size={14} className="text-emerald-400" />;
        case 'edit_file':
        case 'multi_edit_file':
            return <Pencil size={14} className="text-blue-400" />;
        case 'read_file':
        case 'read_multiple_files':
            return <Eye size={14} />;
        case 'list_files':
            return <FolderOpen size={14} />;
        case 'search_files':
        case 'view_file_outline':
            return <Search size={14} />;
        case 'think':
            return <Brain size={14} className="text-purple-400" />;
        case 'ask_user':
            return <MessageSquare size={14} className="text-yellow-400" />;
        case 'generate_design_system':
            return <Palette size={14} className="text-pink-400" />;
        case 'invoke_planning_agent':
        case 'spawn_phase_executor':
            return <Play size={14} className="text-indigo-400" />;
        default:
            return <Play size={14} />;
    }
};

// Extract filename from title for the badge
const extractFilename = (title: string): string | null => {
    if (!title) return null;
    const parts = title.split('/');
    const filename = parts[parts.length - 1];
    if (filename.includes('.')) return filename;
    return null;
};

// Status icon on the right
const StatusIndicator = ({ status, isRetry }: { status: ActivityStatus; isRetry: boolean }) => {
    if (status === 'running') {
        return <Loader2 size={12} className="animate-spin text-blue-400" />;
    }
    if (status === 'failed') {
        return <XCircle size={12} className="text-red-400" />;
    }
    if (isRetry) {
        return <AlertTriangle size={12} className="text-yellow-400" />;
    }
    return <CheckCircle2 size={12} className="text-emerald-400" />;
};

/**
 * Figma dropdown rules:
 * - Think: YES dropdown (shows reasoning text)
 * - Failed/Retry (any tool): YES dropdown (shows error reason, auto-expanded)
 * - Successful bash: NO dropdown (flat row with command pill)
 * - Everything else (Created, Read, Edited, etc.): NO dropdown
 */
const isExpandable = (activity: AgentActivity): boolean => {
    const { activity_type, is_retry, is_retry_group, try_reason, retry_details, status } = activity;

    // Think: always expandable
    if (activity_type === 'think') return true;

    // Failed: expandable to show error
    if (status === 'failed') return true;

    // Retry: expandable to show retry reason/details
    if ((is_retry || is_retry_group) && (try_reason || (retry_details && retry_details.length > 0))) return true;

    // Everything else (including successful bash): NOT expandable
    return false;
};

/**
 * Clean raw LangChain tool output for display.
 * Strips content='...' name='...' tool_call_id='...' wrapper.
 */
const cleanResult = (raw: string): string => {
    if (!raw) return '';
    // Strip LangChain ToolMessage wrapper: content='...' name='run_bash' tool_call_id='...'
    const contentMatch = raw.match(/^content=['"]([\s\S]*?)['"]\s+name=/);
    if (contentMatch) return contentMatch[1];
    // Strip "content=" prefix variants
    if (raw.startsWith("content='") || raw.startsWith('content="')) {
        const end = raw.startsWith("content='") ? raw.lastIndexOf("'") : raw.lastIndexOf('"');
        if (end > 9) return raw.substring(9, end);
    }
    return raw;
};

export function ActivityItem({ activity, isLast }: ActivityItemProps) {
    const {
        activity_type,
        status,
        label,
        title,
        result,
        is_retry_group,
        is_retry,
        retry_attempt,
        retry_details,
        try_reason
    } = activity;

    const isRetryState = is_retry || is_retry_group;
    const expandable = isExpandable(activity);

    // Auto-expand retry/error items (per Figma: errors shown expanded by default)
    const [isExpanded, setIsExpanded] = useState(
        isRetryState || status === 'failed'
    );

    // Live elapsed timer for running activities
    const [elapsed, setElapsed] = useState(0);
    useEffect(() => {
        if (status !== 'running') {
            setElapsed(0);
            return;
        }
        const startTime = activity.created_at ? new Date(activity.created_at).getTime() : Date.now();
        const tick = () => setElapsed(Math.floor((Date.now() - startTime) / 1000));
        tick();
        const interval = setInterval(tick, 1000);
        return () => clearInterval(interval);
    }, [status, activity.created_at]);

    const formatElapsed = (secs: number): string => {
        if (secs < 60) return `${secs}s`;
        const mins = Math.floor(secs / 60);
        const remainSecs = secs % 60;
        return `${mins}m ${remainSecs}s`;
    };

    const isThinkActivity = activity_type === 'think';
    const isBashActivity = activity_type === 'run_bash';
    const filename = (!isThinkActivity && !isBashActivity) ? extractFilename(title) : null;
    // For bash: show command from title, fallback to try_reason description
    const commandText = isBashActivity ? (title || try_reason || null) : null;

    return (
        <div className={cn("border-b border-zinc-800/30 last:border-0", isLast && "border-0")}>
            {/* Main Row */}
            <div
                onClick={() => expandable && setIsExpanded(!isExpanded)}
                className={cn(
                    "flex items-center gap-2 px-3 py-1.5",
                    expandable && "cursor-pointer hover:bg-zinc-800/20",
                    isRetryState && "bg-amber-900/10"
                )}
            >
                {/* Activity Icon */}
                <div className={cn(
                    "flex-shrink-0",
                    status === 'running' && "text-blue-400",
                    status === 'failed' && "text-red-400",
                    status === 'complete' && !isRetryState && "text-zinc-400",
                    isRetryState && "text-amber-400"
                )}>
                    {isRetryState ? <AlertTriangle size={14} className="text-amber-400" /> : getActivityIcon(activity_type)}
                </div>

                {/* Label (verb) */}
                <span className={cn(
                    "text-xs flex-shrink-0",
                    status === 'running' ? "text-zinc-300" : "text-zinc-500"
                )}>
                    {label || activity_type.replace(/_/g, ' ')}
                </span>

                {/* File Badge Pill — for file operations */}
                {filename && (
                    <span className="text-[11px] bg-zinc-800 text-zinc-300 px-1.5 py-0.5 rounded font-mono truncate max-w-[180px]">
                        {filename}
                    </span>
                )}

                {/* Bash Command Badge — for bash operations */}
                {commandText && (
                    <span className="text-[11px] bg-zinc-800 text-zinc-400 px-1.5 py-0.5 rounded font-mono truncate max-w-[200px]">
                        {commandText}
                    </span>
                )}

                {/* Generic title (for generate_design_system, task updates, etc.) */}
                {!filename && !commandText && !isThinkActivity && title && (
                    <span className="text-[11px] text-zinc-500 truncate max-w-[180px]">
                        {title}
                    </span>
                )}

                {/* Live Elapsed Timer */}
                {status === 'running' && elapsed > 0 && (
                    <span className="text-[10px] text-blue-400/70 font-mono tabular-nums">
                        ({formatElapsed(elapsed)})
                    </span>
                )}

                {/* Retry Badge */}
                {isRetryState && (
                    <span className="text-[10px] bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded uppercase tracking-wide font-semibold">
                        {retry_attempt ? `Retry #${retry_attempt}` : 'Retry'}
                    </span>
                )}

                {/* Spacer */}
                <div className="flex-1" />

                {/* Expand Chevron — only for expandable items */}
                {expandable && (
                    <div className="text-zinc-600 flex-shrink-0">
                        {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </div>
                )}

                {/* Status Indicator */}
                <StatusIndicator status={status} isRetry={isRetryState || false} />
            </div>

            {/* Expanded Content — Think reasoning OR Error/Retry details ONLY */}
            {isExpanded && expandable && (
                <div className="pl-9 pr-3 pb-2 animate-in fade-in duration-150">

                    {/* Think: Show reasoning text */}
                    {isThinkActivity && title && (
                        <p className="text-[11px] text-zinc-500 leading-relaxed">
                            {title}
                        </p>
                    )}

                    {/* Error/Retry: Show the title (what went wrong) */}
                    {!isThinkActivity && (status === 'failed' || isRetryState) && (
                        <div className="space-y-1">
                            {/* Retry reason (e.g. "Fixing Lint Errors") */}
                            {try_reason && (
                                <div className="flex items-center gap-1.5">
                                    <span className="text-[11px] text-amber-400/80">{try_reason}</span>
                                </div>
                            )}

                            {/* Error message from result — cleaned of LangChain wrapper */}
                            {result && (
                                <div className="flex items-center gap-1.5">
                                    <span className="text-[11px] text-red-400/80">
                                        {cleanResult(result).substring(0, 200)}
                                    </span>
                                </div>
                            )}

                            {/* Retry attempt history */}
                            {is_retry_group && retry_details && retry_details.length > 0 && (
                                <div className="space-y-1 mt-1">
                                    {retry_details.map((attempt, idx) => (
                                        <div key={idx} className="flex items-start gap-1.5 text-[11px]">
                                            {attempt.error && (
                                                <span className="text-red-400/80">{attempt.error}</span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
