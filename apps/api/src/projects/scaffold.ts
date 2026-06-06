import { and, eq } from "drizzle-orm";
import { createSandbox } from "@deverse/sandbox";
import type { ArtifactType } from "@deverse/contracts";
import { db } from "../db/client";
import { editorFrames, projectDeployments } from "../db/schema";
import { env } from "../config/env";
import { getOrCreateEditorConfig } from "./editor";
import { serializeFrame } from "./editor";
import { publishToProject } from "../agents/session";

// Application-side orchestration over the pure @deverse/sandbox runtime seam.
// The sandbox clones/installs/starts the artifact + writes deverse.json; here we
// add the DB/UI concerns (canvas frame + deployment URL) the Django
// scaffold_artifact tool did. Mirrors workspace_tools.scaffold_artifact steps 7–8.

const sandbox = createSandbox(env.SANDBOX_DRIVER);

const VISUAL_TYPES = new Set<ArtifactType>(["webapp", "dashboard", "slides"]);
const DISPLAY_NAMES: Record<string, string> = {
  webapp: "Web App",
  dashboard: "Dashboard",
  slides: "Slides",
};

const FRAME_WIDTH = 1280;
const FRAME_HEIGHT = 800;

export async function scaffoldArtifactForProject(
  projectId: string,
  type: ArtifactType,
  name: string,
) {
  // 1. Runtime: clone → install → start → register in deverse.json.
  const result = await sandbox.scaffoldArtifact(projectId, type, name);

  let artifactUrl = "";
  let frame = null;

  // 2. Visual artifacts get a canvas frame + (first one) the deployment URL.
  if (VISUAL_TYPES.has(type)) {
    const preview = await sandbox.getPreviewUrl(projectId); // http://localhost:<routerPort>/
    artifactUrl = `${preview.replace(/\/$/, "")}${result.basePath}`;

    const config = await getOrCreateEditorConfig(projectId);
    const frames = await db
      .select()
      .from(editorFrames)
      .where(eq(editorFrames.editor_config_id, config.id));
    const existingCount = frames.length;

    const frameName = `${DISPLAY_NAMES[type] ?? type} — ${result.id}`;
    [frame] = await db
      .insert(editorFrames)
      .values({
        editor_config_id: config.id,
        name: frameName,
        width: FRAME_WIDTH,
        height: FRAME_HEIGHT,
        x: existingCount * (FRAME_WIDTH + 80), // 80px gap, side by side
        y: 0,
        order: existingCount,
        artifact_id: result.id,
        artifact_url: artifactUrl,
      })
      .returning();

    // First visual webapp/dashboard becomes the project's preview URL.
    if (type === "webapp" || type === "dashboard") {
      const firstArtifactFrame = !frames.some((f) => f.artifact_id);
      if (firstArtifactFrame) {
        await db
          .update(projectDeployments)
          .set({ frontend_url: artifactUrl })
          .where(
            and(
              eq(projectDeployments.project_id, projectId),
              eq(projectDeployments.environment, "development"),
            ),
          );
      }
    }

    // Publish CANVAS_FRAME_ADDED over the project SSE stream so the canvas
    // updates without a refresh. Mirrors the agent-core scaffold_artifact seam;
    // here it covers the manual/HTTP scaffold path (no active agent run).
    publishToProject(projectId, {
      type: "CANVAS_FRAME_ADDED",
      _sse_event: "CANVAS_FRAME_ADDED",
      data: {
        artifact_id: result.id,
        artifact_url: artifactUrl,
        name: frameName,
      },
    });
  }

  return {
    ...result,
    artifact_url: artifactUrl,
    frame: frame ? serializeFrame(frame) : null,
  };
}
