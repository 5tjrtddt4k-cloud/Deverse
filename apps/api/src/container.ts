// Composition root — wire dependencies once, at a high level.
// In the hosted deployment this is also where the PRIVATE cloud-ops layer attaches:
// a dynamic import of the private "@deverse/cloud" package (which is NOT part of this
// open-source repo) supplies the multi-tenant cloud sandbox driver + billing. It is
// operational infra tied to our cloud (the Vercel/Supabase pattern), not a withheld
// product feature — the open product is fully functional without it. Stubbed for now.

import { createSandbox, type Sandbox } from "@deverse/sandbox";
import { env } from "./config/env";

export interface Container {
  sandbox: Sandbox;
}

export function createContainer(): Container {
  return {
    sandbox: createSandbox(env.SANDBOX_DRIVER),
  };
}
