import { z } from "zod";

// Billing wire shapes — the single source of truth shared by api + web.
// (OSS self-host is unmetered; these still pin the contract so the UI stays typed.)

export const TopupAmount = z.union([z.literal(3), z.literal(9), z.literal(21)]);
export type TopupAmount = z.infer<typeof TopupAmount>;

export const BillingStatus = z.object({
  plan_name: z.string(),
  balance_remaining_pct: z.number(),
  has_balance: z.boolean(),
  credits_used: z.number(),
  credits_total: z.number(),
  billing_cycle_start: z.string(),
  billing_cycle_end: z.string(),
});
export type BillingStatus = z.infer<typeof BillingStatus>;

export const UsageSummary = z.object({
  plan: z.string(),
  balance_remaining_pct: z.number(),
  has_balance: z.boolean(),
  cycle_start: z.string(),
  cycle_end: z.string(),
  total_cost: z.number().nullable(),
  total_input: z.number().nullable(),
  total_output: z.number().nullable(),
  total_calls: z.number(),
});
export type UsageSummary = z.infer<typeof UsageSummary>;

export const PlanInfo = z.object({
  name: z.string(),
  display_name: z.string(),
  price_monthly: z.string(),
  max_projects: z.number(),
});
export type PlanInfo = z.infer<typeof PlanInfo>;

export const TopupResult = z.object({
  new_balance_pct: z.number(),
  credits_added: z.number(),
});
export type TopupResult = z.infer<typeof TopupResult>;
