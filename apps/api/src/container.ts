// Composition root — wire dependencies once, at a high level.
// This is also where the enterprise overlay gets mounted in the hosted build:
// a dynamic import of "@deverse/enterprise" (absent in OSS) registers billing,
// audit, oauth, github-app, and the cloud sandbox driver. Stubbed for Phase 1.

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
