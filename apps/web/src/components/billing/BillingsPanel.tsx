'use client';

import { useEffect, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { billingStore } from '@/stores/BillingStore';
import type { UsageSummary, PlanInfo, TopupAmount } from '@deverse/contracts';
import { billingApi } from '@/lib/api/BillingApi';

const TOPUP_PACKS: { amount: TopupAmount; label: string; description: string }[] = [
    { amount: 3, label: '$3', description: 'Small boost' },
    { amount: 9, label: '$9', description: 'Medium boost' },
    { amount: 21, label: '$21', description: 'Large boost' },
];

const BillingsPanel = observer(() => {
    const [usage, setUsage] = useState<UsageSummary | null>(null);
    const [plans, setPlans] = useState<PlanInfo[]>([]);
    const [topupLoading, setTopupLoading] = useState<TopupAmount | null>(null);

    useEffect(() => {
        billingStore.fetchStatus();
        billingApi.usage().then(setUsage).catch(() => { });
        billingApi.plans().then(setPlans).catch(() => { });
    }, []);

    const handleTopup = async (amount: TopupAmount) => {
        setTopupLoading(amount);
        try {
            await billingStore.topup(amount);
            // Refresh usage after topup
            const updated = await billingApi.usage();
            setUsage(updated);
        } catch {
            // Stripe integration will replace this
        } finally {
            setTopupLoading(null);
        }
    };

    const { status, usedPct, creditsUsed, creditsTotal, barColour, planName } = billingStore;

    const colourMap = {
        green: 'bg-emerald-500',
        yellow: 'bg-amber-500',
        red: 'bg-red-500',
    };

    const colourTextMap = {
        green: 'text-emerald-400',
        yellow: 'text-amber-400',
        red: 'text-red-400',
    };

    return (
        <div className="p-6 max-w-3xl mx-auto">
            <h1 className="text-xl font-semibold text-zinc-100 mb-6">Billing & Usage</h1>

            {/* Current Plan + Credits */}
            <div className="bg-[#1a1a1a] border border-zinc-800 rounded-xl p-5 mb-6">
                <div className="flex items-center justify-between mb-4">
                    <div>
                        <p className="text-zinc-500 text-xs uppercase tracking-wider">Current Plan</p>
                        <p className="text-zinc-100 text-lg font-medium">{planName}</p>
                    </div>
                    {status && (
                        <div className="text-right">
                            <p className="text-zinc-500 text-xs">Billing Cycle</p>
                            <p className="text-zinc-400 text-sm">
                                {new Date(status.billing_cycle_start).toLocaleDateString()} — {new Date(status.billing_cycle_end).toLocaleDateString()}
                            </p>
                        </div>
                    )}
                </div>

                {/* Credits Counter */}
                <div className="mb-2">
                    <div className="flex items-center justify-between mb-1.5">
                        <span className="text-zinc-400 text-sm">AI Credits Used</span>
                        <span className={`text-sm font-medium ${colourTextMap[barColour]}`}>
                            {creditsUsed.toFixed(2)} / {creditsTotal.toFixed(2)}
                        </span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-zinc-800 overflow-hidden">
                        <div
                            className={`h-full rounded-full transition-all duration-700 ${colourMap[barColour]}`}
                            style={{ width: `${Math.max(1, usedPct)}%` }}
                        />
                    </div>
                </div>

                {usedPct > 85 && (
                    <p className="text-red-400 text-xs mt-2">
                        Running low on AI credits. Buy a top-up or wait for your monthly reset.
                    </p>
                )}
            </div>

            {/* Usage Stats */}
            {usage && (
                <div className="bg-[#1a1a1a] border border-zinc-800 rounded-xl p-5 mb-6">
                    <p className="text-zinc-500 text-xs uppercase tracking-wider mb-4">This Cycle</p>
                    <div className="grid grid-cols-3 gap-4">
                        <div>
                            <p className="text-zinc-500 text-xs">LLM Calls</p>
                            <p className="text-zinc-100 text-lg font-medium">{usage.total_calls}</p>
                        </div>
                        <div>
                            <p className="text-zinc-500 text-xs">Input Tokens</p>
                            <p className="text-zinc-100 text-lg font-medium">
                                {usage.total_input ? (usage.total_input / 1_000_000).toFixed(1) + 'M' : '0'}
                            </p>
                        </div>
                        <div>
                            <p className="text-zinc-500 text-xs">Output Tokens</p>
                            <p className="text-zinc-100 text-lg font-medium">
                                {usage.total_output ? (usage.total_output / 1_000_000).toFixed(1) + 'M' : '0'}
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Top-Up Packs */}
            <div className="bg-[#1a1a1a] border border-zinc-800 rounded-xl p-5 mb-6">
                <p className="text-zinc-500 text-xs uppercase tracking-wider mb-4">Buy More Usage</p>
                <div className="grid grid-cols-3 gap-3">
                    {TOPUP_PACKS.map((pack) => (
                        <button
                            key={pack.amount}
                            onClick={() => handleTopup(pack.amount)}
                            disabled={topupLoading !== null}
                            className="flex flex-col items-center gap-1 p-4 rounded-lg border border-zinc-700 hover:border-emerald-600 hover:bg-emerald-600/5 transition-all disabled:opacity-50"
                        >
                            <span className="text-zinc-100 text-lg font-semibold">{pack.label}</span>
                            <span className="text-zinc-500 text-xs">{pack.description}</span>
                            {topupLoading === pack.amount && (
                                <span className="text-emerald-400 text-[10px]">Processing...</span>
                            )}
                        </button>
                    ))}
                </div>
                <p className="text-zinc-600 text-[10px] mt-3">
                    Top-ups add to your current balance. Unused balance resets on cycle end.
                </p>
            </div>

            {/* Plans Comparison */}
            {plans.length > 0 && (
                <div className="bg-[#1a1a1a] border border-zinc-800 rounded-xl p-5">
                    <p className="text-zinc-500 text-xs uppercase tracking-wider mb-4">Available Plans</p>
                    <div className="grid grid-cols-3 gap-3">
                        {plans.map((plan) => {
                            const isCurrent = plan.display_name === planName;
                            return (
                                <div
                                    key={plan.name}
                                    className={`p-4 rounded-lg border ${isCurrent ? 'border-emerald-600 bg-emerald-600/5' : 'border-zinc-700'}`}
                                >
                                    <p className="text-zinc-100 font-medium">{plan.display_name}</p>
                                    <p className="text-zinc-400 text-lg font-semibold mt-1">
                                        ${parseFloat(plan.price_monthly).toFixed(0)}
                                        <span className="text-zinc-600 text-xs font-normal">/mo</span>
                                    </p>
                                    <p className="text-zinc-500 text-xs mt-2">
                                        Up to {plan.max_projects} projects
                                    </p>
                                    {isCurrent && (
                                        <span className="inline-block mt-2 text-[10px] text-emerald-400 font-medium">
                                            Current Plan
                                        </span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
});

BillingsPanel.displayName = 'BillingsPanel';
export default BillingsPanel;
