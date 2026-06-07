import { Hono } from "hono";
import { BillingStatus, UsageSummary, PlanInfo, TopupResult } from "@deverse/contracts";
import { requireAuth, type AuthVariables } from "../auth/middleware";

// Billing is STUBBED in the OSS build — self-hosting is unmetered (bring your
// own LLM key). These endpoints exist only to keep the frontend's billing UI
// from 404-ing; they always report a healthy, non-exhausted balance so nothing
// in the product is gated. Real metering/Stripe lives in the private
// @deverse/cloud overlay (Phase 11). Shapes mirror apps/web/src/lib/billing.ts.

export const billingRoutes = new Hono<{ Variables: AuthVariables }>();
billingRoutes.use("*", requireAuth);

function cycle() {
  const start = new Date();
  const end = new Date(start.getTime() + 30 * 24 * 60 * 60 * 1000);
  return { start: start.toISOString(), end: end.toISOString() };
}

// GET /api/billing/status/
billingRoutes.get("/status/", (c) => {
  const { start, end } = cycle();
  return c.json(
    BillingStatus.parse({
      plan_name: "Self-Hosted",
      balance_remaining_pct: 100,
      has_balance: true,
      credits_used: 0,
      credits_total: 0,
      billing_cycle_start: start,
      billing_cycle_end: end,
    }),
  );
});

// GET /api/billing/usage/
billingRoutes.get("/usage/", (c) => {
  const { start, end } = cycle();
  return c.json(
    UsageSummary.parse({
      plan: "Self-Hosted",
      balance_remaining_pct: 100,
      has_balance: true,
      cycle_start: start,
      cycle_end: end,
      total_cost: null,
      total_input: null,
      total_output: null,
      total_calls: 0,
    }),
  );
});

// POST /api/billing/topup/ — no-op in OSS (always "full").
billingRoutes.post("/topup/", (c) =>
  c.json(TopupResult.parse({ new_balance_pct: 100, credits_added: 0 })),
);

// GET /api/billing/plans/
billingRoutes.get("/plans/", (c) =>
  c.json([
    PlanInfo.parse({
      name: "self_hosted",
      display_name: "Self-Hosted",
      price_monthly: "0",
      max_projects: 0, // 0 = unlimited in the UI
    }),
  ]),
);
