import { makeAutoObservable, runInAction } from 'mobx';
import type { BillingStatus, TopupAmount } from '@deverse/contracts';
import { billingApi } from '@/lib/api/BillingApi';

class BillingStore {
    status: BillingStatus | null = null;
    loading = false;
    error: string | null = null;
    creditExhausted = false;  // set from SSE CREDIT_EXHAUSTED event

    constructor() {
        makeAutoObservable(this);
    }

    async fetchStatus() {
        this.loading = true;
        try {
            const data = await billingApi.status();
            runInAction(() => {
                this.status = data;
                this.error = null;
                // Clear exhausted flag if balance was replenished
                if (data.has_balance) this.creditExhausted = false;
            });
        } catch (e: unknown) {
            runInAction(() => {
                this.error = e instanceof Error ? e.message : 'Failed to fetch billing status';
            });
        } finally {
            runInAction(() => {
                this.loading = false;
            });
        }
    }

    setCreditExhausted(val: boolean) {
        this.creditExhausted = val;
    }

    get remainingPct() {
        return this.status?.balance_remaining_pct ?? 100;
    }

    /** Credits used this billing cycle */
    get creditsUsed() {
        return this.status?.credits_used ?? 0;
    }

    /** Total credits available (from plan) */
    get creditsTotal() {
        return this.status?.credits_total ?? 0;
    }

    /** Percentage of AI budget used (inverse of remaining) */
    get usedPct() {
        return 100 - this.remainingPct;
    }

    get hasBalance() {
        return this.status?.has_balance ?? true;
    }

    get planName() {
        return this.status?.plan_name ?? 'Pro';
    }

    /** Colour coding for the usage bar (based on used %) */
    get barColour(): 'green' | 'yellow' | 'red' {
        if (this.usedPct < 60) return 'green';
        if (this.usedPct < 85) return 'yellow';
        return 'red';
    }

    async topup(amount: TopupAmount) {
        const res = await billingApi.topup(amount);
        runInAction(() => {
            if (this.status) {
                this.status.balance_remaining_pct = res.new_balance_pct;
                this.status.has_balance = res.new_balance_pct > 0;
                this.creditExhausted = false;
            }
        });
        return res;
    }
}

export const billingStore = new BillingStore();
