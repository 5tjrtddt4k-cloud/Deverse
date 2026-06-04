// @deverse/sandbox — the workspace runtime seam.
// `createSandbox` is the single place the driver is chosen. The cloud driver is NOT
// part of this open repo; it lives in the private cloud-ops package (@deverse/cloud)
// and is only reachable in the hosted deployment.

import type { Sandbox, SandboxDriver } from "./types";
import { SubprocessSandbox } from "./local";

export * from "./types";
export { SubprocessSandbox } from "./local";
// Manifest reader for consumers that want to inspect a workspace's deverse.json.
export { readManifest, type DeverseManifest, type ArtifactEntry } from "./workspace";
// Agent-facing workspace state (read_project_context).
export {
  getProjectContext,
  type ProjectContext,
  type ArtifactContext,
} from "./context";

export function createSandbox(driver: SandboxDriver = "local"): Sandbox {
  if (driver === "cloud") {
    throw new Error(
      "SANDBOX_DRIVER=cloud requires the private cloud-ops package (@deverse/cloud), " +
        "which is not part of the open-source build. Use SANDBOX_DRIVER=local (default).",
    );
  }
  return new SubprocessSandbox();
}
