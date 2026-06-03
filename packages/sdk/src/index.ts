// @deverse/sdk — typed API client for web -> api.
//
// In Phase 2 this is generated from the api's OpenAPI document (itself derived from
// @deverse/contracts Zod schemas) via `just gen-sdk`. web imports ONLY this client,
// never raw fetch/axios — so a schema change lights up every wrong call at compile time.
//
// Phase 1 stub: a minimal typed health call to prove the chain end to end.

import type { Health } from "@deverse/contracts";

export interface ClientOptions {
  /** Base URL of the api, e.g. http://localhost:8080 */
  baseUrl: string;
  fetch?: typeof globalThis.fetch;
}

export function createClient({ baseUrl, fetch = globalThis.fetch }: ClientOptions) {
  return {
    async health(): Promise<Health> {
      const res = await fetch(`${baseUrl}/health`);
      if (!res.ok) throw new Error(`health check failed: ${res.status}`);
      return (await res.json()) as Health;
    },
  };
}

export type DeverseClient = ReturnType<typeof createClient>;
