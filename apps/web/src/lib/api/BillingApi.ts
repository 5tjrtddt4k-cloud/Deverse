import api from '@/libs/axios';
import type {
    BillingStatus,
    UsageSummary,
    PlanInfo,
    TopupResult,
    TopupAmount,
} from '@deverse/contracts';

export class BillingApi {
    status(): Promise<BillingStatus> {
        return api.get('/api/billing/status/').then((r) => r.data);
    }

    usage(projectId?: string): Promise<UsageSummary> {
        const params = projectId ? { project_id: projectId } : {};
        return api.get('/api/billing/usage/', { params }).then((r) => r.data);
    }

    plans(): Promise<PlanInfo[]> {
        return api.get('/api/billing/plans/').then((r) => r.data);
    }

    topup(amount: TopupAmount): Promise<TopupResult> {
        return api.post('/api/billing/topup/', { amount }).then((r) => r.data);
    }
}

export const billingApi = new BillingApi();
