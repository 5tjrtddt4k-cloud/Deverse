import { useState, useEffect } from 'react';
import { AgentActivity } from '@/types/chat';
import { ActivityItem } from './ActivityItem';
import { cn } from '@/lib/utils';
import { ChevronDown, ChevronRight, CheckCircle2, Loader2 } from 'lucide-react';

interface PhaseGroupProps {
    title: string;
    activities: AgentActivity[];
    status: 'active' | 'complete' | 'idle';
    isActive?: boolean;
}

export function PhaseGroup({ title, activities, status, isActive = false }: PhaseGroupProps) {
    const [isExpanded, setIsExpanded] = useState(isActive || status === 'active');

    // Auto-expand if active
    useEffect(() => {
        if (isActive || status === 'active') {
            setIsExpanded(true);
        }
    }, [isActive, status]);

    const isComplete = status === 'complete' || (activities.length > 0 && activities.every(a => a.status === 'complete'));
    const isRunning = status === 'active' || activities.some(a => a.status === 'running');

    return (
        <div className="mb-1 last:mb-0">
            {/* Sub-phase Header */}
            <button
                onClick={() => setIsExpanded(!isExpanded)}
                className={cn(
                    "w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded transition-colors",
                    "hover:bg-zinc-800/40",
                    isRunning && "text-blue-400",
                    isComplete && !isRunning && "text-zinc-400",
                    !isRunning && !isComplete && "text-zinc-500"
                )}
            >
                {/* Status Icon */}
                <div className="flex-shrink-0 w-4">
                    {isRunning ? (
                        <Loader2 size={14} className="animate-spin text-blue-400" />
                    ) : isComplete ? (
                        <CheckCircle2 size={14} className="text-emerald-500" />
                    ) : (
                        isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />
                    )}
                </div>

                {/* Title */}
                <span className={cn(
                    "font-medium text-left flex-1",
                    isComplete && "text-zinc-400"
                )}>
                    {title}
                </span>

                {/* Hide/Show Button */}
                <span className={cn(
                    "text-[10px] px-1.5 py-0.5 rounded uppercase tracking-wider",
                    "bg-zinc-800/50 text-zinc-500 hover:bg-zinc-700/50 hover:text-zinc-400"
                )}>
                    {isExpanded ? 'Hide' : 'Show'}
                </span>
            </button>

            {/* Activities List */}
            {isExpanded && (
                <div className="ml-4 border-l border-zinc-800/50 pl-2 mt-1 animate-in slide-in-from-top-1 duration-150">
                    {activities.map((activity, idx) => (
                        <ActivityItem
                            key={activity.id || idx}
                            activity={activity}
                            isLast={idx === activities.length - 1}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
