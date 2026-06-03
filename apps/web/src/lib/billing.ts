import api from '@/libs/axios';

// ── Types ──────────────────────────────────────────────────────────────────────

export interface BillingStatus {
    plan_name: string;
    balance_remaining_pct: number;  // 0–100 (kept for backwards compat)
    has_balance: boolean;
    credits_used: number;           // e.g. 12.50
    credits_total: number;          // e.g. 33.30
    billing_cycle_start: string;
    billing_cycle_end: string;
}

export interface UsageSummary {
    plan: string;
    balance_remaining_pct: number;
    has_balance: boolean;
    cycle_start: string;
    cycle_end: string;
    total_cost: number | null;
    total_input: number | null;
    total_output: number | null;
    total_calls: number;
}

export interface PlanInfo {
    name: string;
    display_name: string;
    price_monthly: string;
    max_projects: number;
}

/** Top-up charge amounts. Credits added = amount × TOPUP_RATIO (0.333). */
export type TopupAmount = 3 | 9 | 21;

// ── API calls ──────────────────────────────────────────────────────────────────

export const getBillingStatus = async (): Promise<BillingStatus> =>
    (await api.get('/api/billing/status/')).data;

export const getUsageSummary = async (projectId?: string): Promise<UsageSummary> => {
    const params = projectId ? { project_id: projectId } : {};
    return (await api.get('/api/billing/usage/', { params })).data;
};

export const applyTopup = async (amount: TopupAmount): Promise<{ new_balance_pct: number; credits_added: number }> =>
    (await api.post('/api/billing/topup/', { amount })).data;

export const getPlans = async (): Promise<PlanInfo[]> =>
    (await api.get('/api/billing/plans/')).data;
