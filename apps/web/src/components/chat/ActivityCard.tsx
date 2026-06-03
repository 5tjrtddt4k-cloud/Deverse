import { AgentActivity } from '@/types/chat';
import { SubPhaseGroup } from './SubPhaseGroup';
import { cn } from '@/lib/utils';
import { useState, useMemo, useEffect, useRef } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';

interface ActivityCardProps {
    phase: string;
    activities: AgentActivity[];
    isActive?: boolean;
}

/**
 * ActivityCard - Main container for a sub-agent's work
 *
 * Groups activities by phase_title (e.g., "Setting up authentication", "Installing dependencies")
 * Maps to the "Activity Card" in the SSE contract.
 * Auto-collapses when all activities complete.
 */
export function ActivityCard({ phase, activities, isActive }: ActivityCardProps) {
    const hasRunning = activities.some(a => a.status === 'running');
    // "Done" = nothing is actively running. Covers complete, failed, AND
    // stale 'started' activities that never got a completion event.
    const isDone = activities.length > 0 && !hasRunning;

    // Start collapsed if nothing is running (e.g. hydrated from history)
    const [expanded, setExpanded] = useState(() => !isDone);
    const wasRunningRef = useRef(hasRunning);

    // Auto-collapse when work finishes, auto-expand when it starts
    useEffect(() => {
        if (wasRunningRef.current && !hasRunning) {
            setExpanded(false);
        }
        if (hasRunning && !wasRunningRef.current) {
            setExpanded(true);
        }
        wasRunningRef.current = hasRunning;
    }, [hasRunning]);

    // Convert active-tense phase names to past tense when done
    const displayPhase = useMemo(() => {
        if (hasRunning) return phase;
        // Common patterns: "Building X" → "Built X", "Planning X" → "Planned X"
        const pastTenseMap: [RegExp, string][] = [
            [/^Building\b/i, 'Built'],
            [/^Planning\b/i, 'Planned'],
            [/^Creating\b/i, 'Created'],
            [/^Setting up\b/i, 'Set up'],
            [/^Installing\b/i, 'Installed'],
            [/^Configuring\b/i, 'Configured'],
            [/^Generating\b/i, 'Generated'],
            [/^Designing\b/i, 'Designed'],
            [/^Implementing\b/i, 'Implemented'],
            [/^Adding\b/i, 'Added'],
            [/^Updating\b/i, 'Updated'],
            [/^Fixing\b/i, 'Fixed'],
            [/^Running\b/i, 'Ran'],
            [/^Testing\b/i, 'Tested'],
            [/^Deploying\b/i, 'Deployed'],
            [/^Migrating\b/i, 'Migrated'],
            [/^Refactoring\b/i, 'Refactored'],
            [/^Optimizing\b/i, 'Optimized'],
            [/^Analyzing\b/i, 'Analyzed'],
        ];
        for (const [pattern, replacement] of pastTenseMap) {
            if (pattern.test(phase)) {
                return phase.replace(pattern, replacement);
            }
        }
        return phase;
    }, [phase, hasRunning]);

    // Planner shows flat list, others group by phase_name (each phase becomes a sub-group)
    const isPlannerCard = activities.length > 0 && activities[0].agent_type === 'planner';

    // Group activities by phase_name (e.g., "Setup & Auth Foundation", "Setup & User Auth")
    const subPhaseGroups = useMemo(() => {
        if (isPlannerCard) {
            // Planner: Only show file creations (per Figma design).
            // Hide internal process activities (think, read_file, update_task_status, etc.)
            const PLANNER_VISIBLE_TYPES = new Set([
                'write_file', 'write_multiple_files', 'generate_design_system'
            ]);
            const filtered = activities.filter(a =>
                PLANNER_VISIBLE_TYPES.has(a.activity_type)
            );
            return [{
                subPhaseTitle: null, // null = don't show header
                activities: filtered,
                hasRunning: filtered.some(a => a.status === 'running')
            }];
        }

        // Backend/Frontend: Group by phase_name (each phase is a collapsible sub-group)
        const groups: { [subPhase: string]: AgentActivity[] } = {};
        const groupOrder: string[] = []; // preserve insertion order

        activities.forEach(activity => {
            const subPhase = activity.phase_name || "Processing";
            if (!groups[subPhase]) {
                groups[subPhase] = [];
                groupOrder.push(subPhase);
            }
            groups[subPhase].push(activity);
        });

        return groupOrder.map(subPhase => ({
            subPhaseTitle: subPhase,
            activities: groups[subPhase],
            hasRunning: groups[subPhase].some(a => a.status === 'running')
        }));
    }, [activities, isPlannerCard]);

    return (
        <div className={cn(
            "rounded-lg border mb-4 transition-all duration-200",
            hasRunning
                ? "bg-zinc-900/60 border-zinc-700/50"
                : "bg-zinc-900/40 border-zinc-800/50"
        )}>
            {/* Header */}
            <div className="w-full px-3 py-2.5 flex items-center gap-2.5 rounded-t-lg">
                {/* Status Icon */}
                {hasRunning ? (
                    <Loader2 size={16} className="animate-spin text-blue-400 flex-shrink-0" />
                ) : (
                    <CheckCircle2 size={16} className="text-emerald-400 flex-shrink-0" />
                )}

                <span className={cn(
                    "text-sm font-medium flex-1 text-left",
                    hasRunning ? "text-zinc-100" : "text-zinc-300"
                )}>
                    {displayPhase}
                </span>

                <button
                    onClick={() => setExpanded(!expanded)}
                    className="text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors px-1.5 py-0.5"
                >
                    {expanded ? 'Hide' : 'Show'}
                </button>
            </div>

            {/* Sub-Phase Groups */}
            {expanded && (
                <div className="pb-2">
                    {subPhaseGroups.map((group, idx) => (
                        <SubPhaseGroup
                            key={`${group.subPhaseTitle}-${idx}`}
                            subPhaseTitle={group.subPhaseTitle}
                            activities={group.activities}
                            isActive={group.hasRunning}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
