import { ProjectSchema, ProjectStatusView, Deployment, CanvasImage } from "@deverse/contracts";
import type { projects, projectDeployments, canvasImages } from "../db/schema";

// Mirrors apps/projects/serializers.py field lists exactly (snake_case).
// The project/status/deployment serializers validate against @deverse/contracts
// so the API output and the web's types stay in lockstep.

type ProjectRow = typeof projects.$inferSelect;
type DeploymentRow = typeof projectDeployments.$inferSelect;
type CanvasImageRow = typeof canvasImages.$inferSelect;

export const PROJECT_TYPE_CHOICES = [
  "full_stack_app",
  "frontend_only",
  "data_visualizer",
  "slides",
] as const;

export const VALID_THEMES = [
  "midnight_luxe",
  "brutalist",
  "sunrise",
  "terminal",
  "neon",
  "aurora",
  "mono",
  "ocean",
  "rose",
  "emerald",
  "slate",
  "glassmorphism",
];

export function serializeDeployment(d: DeploymentRow) {
  return Deployment.parse({
    id: d.id,
    environment: d.environment,
    frontend_url: d.frontend_url,
    backend_url: d.backend_url,
    custom_domain: d.custom_domain,
    ssl_enabled: d.ssl_enabled,
    is_active: d.is_active,
    created_at: d.created_at,
  });
}

export function serializeProject(
  p: ProjectRow,
  deployments: DeploymentRow[] = [],
) {
  return ProjectSchema.parse({
    id: p.id,
    name: p.name,
    description: p.description,
    project_type: p.project_type,
    stack_type: p.stack_type,
    theme_id: p.theme_id,
    theme_config: p.theme_config,
    data_schema_cache: p.data_schema_cache,
    repo_url: p.repo_url,
    status: p.status,
    progress: p.progress,
    current_step: p.current_step,
    error_message: p.error_message,
    pod_name: p.pod_name,
    backend_container_name: p.backend_container_name,
    frontend_container_name: p.frontend_container_name,
    backend_port: p.backend_port,
    frontend_port: p.frontend_port,
    aws_instance_id: p.aws_instance_id,
    deployments: deployments.map(serializeDeployment),
    created_at: p.created_at,
    updated_at: p.updated_at,
  });
}

export function serializeProjectStatus(
  p: ProjectRow,
  deployments: DeploymentRow[] = [],
) {
  return ProjectStatusView.parse({
    id: p.id,
    name: p.name,
    project_type: p.project_type,
    stack_type: p.stack_type,
    theme_id: p.theme_id,
    theme_config: p.theme_config,
    status: p.status,
    progress: p.progress,
    current_step: p.current_step,
    error_message: p.error_message,
    backend_port: p.backend_port,
    frontend_port: p.frontend_port,
    deployments: deployments.map(serializeDeployment),
    updated_at: p.updated_at,
  });
}

export function serializeCanvasImage(img: CanvasImageRow) {
  return CanvasImage.parse({
    id: img.id,
    filename: img.filename,
    mime_type: img.mime_type,
    file_size: img.file_size,
    x: img.x,
    y: img.y,
    width: img.width,
    height: img.height,
    url: `/api/projects/${img.project_id}/canvas-images/files/${img.filename}`,
    created_at: img.created_at,
  });
}

export interface ProjectCreateInput {
  name?: unknown;
  description?: unknown;
  project_type?: unknown;
  stack_type?: unknown;
  theme_id?: unknown;
  theme_config?: unknown;
  data_schema?: unknown; // frontend field name (multipart JSON string)
  data_schema_cache?: unknown;
  data_source_file?: unknown;
  skip_agent?: unknown;
}

export type ValidatedProjectCreate = {
  name: string;
  description: string;
  project_type: (typeof PROJECT_TYPE_CHOICES)[number];
  stack_type: string | null;
  theme_id: string;
  theme_config: Record<string, unknown>;
  data_schema_cache: unknown;
};

// Replicates ProjectCreateSerializer validation. Returns either field errors
// (DRF-style) or the cleaned data.
export function validateProjectCreate(
  body: ProjectCreateInput,
):
  | { ok: false; errors: Record<string, string> | { detail: string } }
  | { ok: true; data: ValidatedProjectCreate } {
  const name = typeof body.name === "string" ? body.name : "";
  const description =
    typeof body.description === "string" ? body.description : "";
  const projectType =
    typeof body.project_type === "string" ? body.project_type : "";

  if (!name) return { ok: false, errors: { name: "This field is required." } };
  if (!description)
    return { ok: false, errors: { description: "This field is required." } };

  if (!PROJECT_TYPE_CHOICES.includes(projectType as never)) {
    return {
      ok: false,
      errors: {
        project_type: `Invalid project type '${projectType}'. Must be one of: ${PROJECT_TYPE_CHOICES.join(", ")}`,
      },
    };
  }
  const project_type = projectType as (typeof PROJECT_TYPE_CHOICES)[number];

  // theme_id
  const themeId = typeof body.theme_id === "string" ? body.theme_id : "";
  if (themeId && !VALID_THEMES.includes(themeId)) {
    return {
      ok: false,
      errors: {
        theme_id: `Invalid theme '${themeId}'. Must be one of: ${VALID_THEMES.join(", ")}`,
      },
    };
  }

  // theme_config
  let themeConfig: Record<string, unknown> = {};
  if (body.theme_config != null && body.theme_config !== "") {
    if (typeof body.theme_config !== "object" || Array.isArray(body.theme_config)) {
      return { ok: false, errors: { theme_config: "theme_config must be a JSON object" } };
    }
    const allowed = ["--", "light__--", "dark__--"];
    for (const key of Object.keys(body.theme_config)) {
      if (!allowed.some((p) => key.startsWith(p))) {
        return {
          ok: false,
          errors: {
            theme_config: `Invalid key '${key}'. Only CSS variable names (starting with --) or scoped keys (light__--*, dark__--*) are allowed.`,
          },
        };
      }
    }
    themeConfig = body.theme_config as Record<string, unknown>;
  }

  // cross-field: data/slides require a data file; web apps reject one
  let stack_type: string | null =
    typeof body.stack_type === "string" ? body.stack_type : "django_nextjs";
  if (project_type === "data_visualizer" || project_type === "slides") {
    if (!body.data_source_file) {
      return {
        ok: false,
        errors: { data_source_file: "Data/slides projects require a data file upload." },
      };
    }
    stack_type = null;
  } else if (body.data_source_file) {
    return {
      ok: false,
      errors: { data_source_file: "Web app projects don't accept data source files." },
    };
  }

  // The frontend posts the analyzed schema as `data_schema` (a JSON string in
  // multipart). Accept that (and the legacy data_schema_cache) → data_schema_cache.
  let dataSchemaCache: unknown = body.data_schema_cache ?? null;
  if (body.data_schema != null && body.data_schema !== "") {
    dataSchemaCache =
      typeof body.data_schema === "string"
        ? (() => {
            try { return JSON.parse(body.data_schema as string); } catch { return null; }
          })()
        : body.data_schema;
  }

  return {
    ok: true,
    data: {
      name,
      description,
      project_type,
      stack_type,
      theme_id: themeId,
      theme_config: themeConfig,
      data_schema_cache: dataSchemaCache,
    },
  };
}
