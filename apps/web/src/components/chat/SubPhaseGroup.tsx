import { AgentActivity } from '@/types/chat';
import { ActivityItem } from './ActivityItem';
import { cn } from '@/lib/utils';
import { useState, useEffect, useRef, useMemo } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

// Internal activities hidden from user (bookkeeping, exploration)
const HIDDEN_ACTIVITY_TYPES = new Set([
    'update_task_status',
    'batch_update_tasks',
]);

interface SubPhaseGroupProps {
    subPhaseTitle: string | null; // null = flat display (planner)
    activities: AgentActivity[];
    isActive?: boolean;
}

/**
 * SubPhaseGroup - Collapsible section within an Activity Card
 *
 * - Auto-collapses when all activities complete (only active phase stays open)
 * - 30vh max-height with scroll for long activity lists
 * - Filters out internal bookkeeping activities
 */
export function SubPhaseGroup({ subPhaseTitle, activities, isActive }: SubPhaseGroupProps) {
    const hasRunning = activities.some(a => a.status === 'running');
    const isDone = activities.length > 0 && !hasRunning;

    // Filter out internal bookkeeping activities
    const visibleActivities = useMemo(() =>
        activities.filter(a => !HIDDEN_ACTIVITY_TYPES.has(a.activity_type)),
        [activities]
    );

    // Start collapsed if nothing is running (hydrated from history)
    const [expanded, setExpanded] = useState(() => !isDone);
    const wasRunningRef = useRef(hasRunning);

    useEffect(() => {
        if (wasRunningRef.current && !hasRunning) {
            setExpanded(false);
        }
        if (hasRunning && !wasRunningRef.current) {
            setExpanded(true);
        }
        wasRunningRef.current = hasRunning;
    }, [hasRunning]);

    // Flat display for planner (no header, no grouping)
    if (subPhaseTitle === null) {
        return (
            <div>
                {visibleActivities.map((activity, idx) => (
                    <ActivityItem
                        key={activity.id || idx}
                        activity={activity as any}
                        isLast={idx === visibleActivities.length - 1}
                    />
                ))}
            </div>
        );
    }

    const activityCount = visibleActivities.length;

    // Normal grouped display with collapsible header
    return (
        <div className="border-b border-zinc-800/30 last:border-0">
            {/* Sub-Phase Header */}
            <button
                onClick={() => setExpanded(!expanded)}
                className={cn(
                    "w-full px-3 py-2 flex items-center gap-2 hover:bg-zinc-800/20 transition-colors text-left",
                    hasRunning && "bg-blue-900/10"
                )}
            >
                <div className="text-zinc-600 flex-shrink-0">
                    {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </div>

                <span className={cn(
                    "text-xs font-medium flex-1",
                    hasRunning ? "text-zinc-200" : isDone ? "text-zinc-400" : "text-zinc-300"
                )}>
                    {subPhaseTitle}
                </span>

                {/* Activity count badge when collapsed */}
                {!expanded && activityCount > 0 && (
                    <span className="text-[10px] text-zinc-600">
                        {activityCount} steps
                    </span>
                )}
            </button>

            {/* Activity Steps — scrollable at 30vh max */}
            {expanded && (
                <div className="pl-5 max-h-[30vh] overflow-y-auto scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-transparent">
                    {visibleActivities.map((activity, idx) => (
                        <ActivityItem
                            key={activity.id || idx}
                            activity={activity as any}
                            isLast={idx === visibleActivities.length - 1}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
