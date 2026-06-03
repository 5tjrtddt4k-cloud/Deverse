import type { ExecResult, Sandbox, ScaffoldResult } from "./types";
import type { ArtifactType } from "@deverse/contracts";

const NOT_IMPLEMENTED =
  "SubprocessSandbox is a Phase 1 stub — workspace runtime is implemented in Phase 3 " +
  "(ports services/workspace + tools/workspace_tools.py from the existing backend).";

/**
 * OSS default driver. Runs the generated bun-monorepo workspace as a host process
 * tree under DEVERSE_WORKSPACE_DIR — no containers, SQLite, localhost ports.
 *
 * Stubbed for the Phase 1 walking skeleton: the interface and selection wiring are
 * proven now; the implementation lands in Phase 3.
 */
export class SubprocessSandbox implements Sandbox {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async createWorkspace(_projectId: string): Promise<{ path: string }> {
    throw new Error(NOT_IMPLEMENTED);
  }

  async scaffoldArtifact(
    _projectId: string,
    _type: ArtifactType,
    _name: string,
  ): Promise<ScaffoldResult> {
    throw new Error(NOT_IMPLEMENTED);
  }

  async exec(_projectId: string, _cmd: string[]): Promise<ExecResult> {
    throw new Error(NOT_IMPLEMENTED);
  }

  async getPreviewUrl(_projectId: string): Promise<string> {
    throw new Error(NOT_IMPLEMENTED);
  }

  async teardown(_projectId: string): Promise<void> {
    throw new Error(NOT_IMPLEMENTED);
  }
}
