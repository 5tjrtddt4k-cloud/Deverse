'use client';

import { observer } from 'mobx-react-lite';
import { ActivityEventData } from '@deverse/contracts';
import { cn } from '@/lib/utils';

interface InlineActivityProps {
    activity: ActivityEventData;
}

export const InlineActivity = observer(({ activity }: InlineActivityProps) => {
    const { icon, label, title, status } = activity;

    // Status indicators
    const statusIcon = status === 'running' ? (
        <span className="animate-spin inline-block">⏳</span>
    ) : status === 'complete' ? (
        <span className="text-green-500">✓</span>
    ) : status === 'failed' || status === 'error' ? (
        <span className="text-red-500">✗</span>
    ) : null;

    return (
        <div className="flex items-center gap-1.5 text-xs text-gray-500 py-0.5 pl-4">
            <span>{icon}</span>
            <span>{label}</span>
            <span className="text-gray-400 truncate max-w-[200px]">{title}</span>
            {statusIcon}
        </div>
    );
});

// Group multiple inline activities
interface InlineActivityGroupProps {
    activities: ActivityEventData[];
}

export const InlineActivityGroup = observer(({ activities }: InlineActivityGroupProps) => {
    if (activities.length === 0) return null;

    return (
        <div className="border-l-2 border-gray-200 ml-2 mt-1 mb-2">
            {activities.map((activity) => (
                <InlineActivity key={activity.id} activity={activity} />
            ))}
        </div>
    );
});
