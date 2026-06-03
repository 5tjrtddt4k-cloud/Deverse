// @deverse/sandbox — the workspace runtime seam.
// `createSandbox` is the single place the driver is chosen. The cloud driver is NOT
// part of the OSS package; it lives in the gitignored enterprise overlay and is only
// reachable in the hosted build.

import type { Sandbox, SandboxDriver } from "./types";
import { SubprocessSandbox } from "./local";

export * from "./types";
export { SubprocessSandbox } from "./local";

export function createSandbox(driver: SandboxDriver = "local"): Sandbox {
  if (driver === "cloud") {
    throw new Error(
      "SANDBOX_DRIVER=cloud requires the @deverse/enterprise overlay, which is not " +
        "present in the open-source build. Use SANDBOX_DRIVER=local (default).",
    );
  }
  return new SubprocessSandbox();
}
