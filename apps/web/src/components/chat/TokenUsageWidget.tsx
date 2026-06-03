'use client';

import { observer } from 'mobx-react-lite';
import { useChatStore } from '@/stores';
import { cn } from '@/lib/utils';
import { useState } from 'react';

// Pricing per million tokens — mirrors backend token_budget.py MODEL_PRICING
// Cache read = 90% discount on input (Gemini 2.5+/3), 75% on Gemini 2.0
const MODEL_PRICING: Record<string, { input: number; inputCached: number; output: number; label: string }> = {
    'gemini-3.1-pro-preview':  { input: 2.00, inputCached: 0.20,  output: 12.00, label: 'Gemini 3.1 Pro' },
    'gemini-3-flash-preview':  { input: 0.50, inputCached: 0.05,  output: 3.00,  label: 'Gemini 3 Flash' },
    'gemini-2.5-pro':          { input: 1.25, inputCached: 0.125, output: 10.00, label: 'Gemini 2.5 Pro' },
    'gemini-2.5-pro-preview':  { input: 1.25, inputCached: 0.125, output: 10.00, label: 'Gemini 2.5 Pro' },
    'gemini-2.5-flash':        { input: 0.30, inputCached: 0.03,  output: 2.50,  label: 'Gemini 2.5 Flash' },
    'gemini-2.5-flash-preview':{ input: 0.30, inputCached: 0.03,  output: 2.50,  label: 'Gemini 2.5 Flash' },
    'gemini-2.5-flash-lite':   { input: 0.10, inputCached: 0.01,  output: 0.40,  label: 'Gemini 2.5 Flash-Lite' },
    'gemini-2.0-flash':        { input: 0.10, inputCached: 0.025, output: 0.40,  label: 'Gemini 2.0 Flash' },
    'gemini-2.0-flash-exp':    { input: 0.10, inputCached: 0.025, output: 0.40,  label: 'Gemini 2.0 Flash' },
};

const DEFAULT_PRICING = { input: 0.50, inputCached: 0.05, output: 3.00, label: 'Unknown Model' };

function getPricing(model: string | null) {
    if (!model) return DEFAULT_PRICING;
    return MODEL_PRICING[model] || MODEL_PRICING[model.toLowerCase()] || DEFAULT_PRICING;
}

export const TokenUsageWidget = observer(() => {
    const chatStore = useChatStore();
    const {
        totalInputTokens,
        totalOutputTokens,
        totalCacheReadTokens,
        totalReasoningTokens,
        modelName,
        budgetWarning
    } = chatStore;
    const [showTooltip, setShowTooltip] = useState(false);

    const totalTokens = totalInputTokens + totalOutputTokens;

    if (totalTokens === 0) return null;

    // Dynamic pricing based on model
    const pricing = getPricing(modelName);

    // Format large numbers
    const formatTokens = (n: number) => {
        if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
        if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
        return n.toString();
    };

    // Cost calculations
    const nonCachedInputTokens = totalInputTokens - totalCacheReadTokens;
    const inputCost = (nonCachedInputTokens / 1_000_000) * pricing.input
        + (totalCacheReadTokens / 1_000_000) * pricing.inputCached;
    const outputCost = (totalOutputTokens / 1_000_000) * pricing.output;
    const totalCost = inputCost + outputCost;

    const formatCost = (cost: number) => {
        if (cost < 0.001) return '<$0.001';
        if (cost < 0.01) return `$${cost.toFixed(4)}`;
        return `$${cost.toFixed(3)}`;
    };

    const contentOutputTokens = totalOutputTokens - totalReasoningTokens;

    return (
        <div
            className="relative"
            onMouseEnter={() => setShowTooltip(true)}
            onMouseLeave={() => setShowTooltip(false)}
        >
            <div className={cn(
                "flex items-center gap-1.5 text-[10px] px-2 py-1 rounded cursor-help transition-colors",
                budgetWarning
                    ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                    : "bg-zinc-800 text-zinc-500 hover:text-zinc-300"
            )}>
                <span>{formatTokens(totalTokens)}</span>
                <span className="text-zinc-600">|</span>
                <span className="text-emerald-500">{formatCost(totalCost)}</span>
                {budgetWarning && <span className="animate-pulse">⚠️</span>}
            </div>

            {/* Tooltip */}
            {showTooltip && (
                <div className="absolute top-full mt-2 right-0 z-50 w-64 p-2.5 bg-zinc-900 border border-zinc-800 rounded-lg shadow-xl text-xs text-zinc-400">
                    <div className="space-y-1">
                        {/* Input section */}
                        <div className="flex justify-between">
                            <span>Input</span>
                            <div className="text-right">
                                <span className="text-zinc-200">{totalInputTokens.toLocaleString()}</span>
                                <span className="text-zinc-600 ml-2">{formatCost(inputCost)}</span>
                            </div>
                        </div>
                        {totalCacheReadTokens > 0 && (
                            <div className="flex justify-between pl-3 text-[10px]">
                                <span className="text-green-400">Cached</span>
                                <span className="text-green-400">{totalCacheReadTokens.toLocaleString()}</span>
                            </div>
                        )}

                        {/* Output section */}
                        <div className="flex justify-between">
                            <span>Output</span>
                            <div className="text-right">
                                <span className="text-zinc-200">{totalOutputTokens.toLocaleString()}</span>
                                <span className="text-zinc-600 ml-2">{formatCost(outputCost)}</span>
                            </div>
                        </div>
                        {totalReasoningTokens > 0 && (
                            <>
                                <div className="flex justify-between pl-3 text-[10px]">
                                    <span className="text-blue-400">Thinking</span>
                                    <span className="text-blue-400">{totalReasoningTokens.toLocaleString()}</span>
                                </div>
                                <div className="flex justify-between pl-3 text-[10px]">
                                    <span className="text-zinc-500">Content</span>
                                    <span className="text-zinc-500">{contentOutputTokens.toLocaleString()}</span>
                                </div>
                            </>
                        )}

                        {/* Total */}
                        <div className="flex justify-between pt-1 border-t border-zinc-800 font-medium">
                            <span>Total</span>
                            <div className="text-right">
                                <span className="text-zinc-200">{totalTokens.toLocaleString()}</span>
                                <span className="text-emerald-400 ml-2">{formatCost(totalCost)}</span>
                            </div>
                        </div>

                        {/* Rate info — dynamic */}
                        <div className="pt-1 border-t border-zinc-800 text-[9px] text-zinc-600">
                            {pricing.label} &middot; ${pricing.input}/M in &middot; ${pricing.output}/M out
                        </div>

                        {budgetWarning && (
                            <p className="text-amber-500 mt-1 border-t border-amber-900/30 pt-1 text-[10px]">
                                {budgetWarning}
                            </p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
});
