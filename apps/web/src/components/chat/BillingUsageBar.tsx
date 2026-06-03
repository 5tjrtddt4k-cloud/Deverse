'use client';

import { useEffect } from 'react';
import { observer } from 'mobx-react-lite';
import { billingStore } from '@/stores/BillingStore';

/**
 * Compact billing usage bar for the ChatPanel header.
 * Shows: plan name, percentage bar, and credit-exhausted state.
 * Fetches billing status on mount and after CREDIT_EXHAUSTED events.
 */
const BillingUsageBar = observer(() => {
    useEffect(() => {
        billingStore.fetchStatus();
    }, []);

    const { status, creditExhausted, creditsUsed, creditsTotal, usedPct, barColour, planName } = billingStore;

    if (!status) return null;

    const colourMap = {
        green: 'bg-emerald-500',
        yellow: 'bg-amber-500',
        red: 'bg-red-500',
    };

    return (
        <div className="flex items-center gap-2 text-[10px] text-zinc-500">
            <span className="text-zinc-400">{planName}</span>
            <div className="w-16 h-1.5 rounded-full bg-zinc-800 overflow-hidden" title={`${creditsUsed.toFixed(2)} / ${creditsTotal.toFixed(2)} credits used`}>
                <div
                    className={`h-full rounded-full transition-all duration-500 ${colourMap[barColour]}`}
                    style={{ width: `${Math.max(2, usedPct)}%` }}
                />
            </div>
            <span className={creditExhausted ? 'text-red-400 font-medium' : ''}>
                {creditExhausted
                    ? `${creditsTotal.toFixed(0)}/${creditsTotal.toFixed(0)}`
                    : `${creditsUsed.toFixed(1)}/${creditsTotal.toFixed(0)}`
                }
            </span>
        </div>
    );
});

BillingUsageBar.displayName = 'BillingUsageBar';
export { BillingUsageBar };
