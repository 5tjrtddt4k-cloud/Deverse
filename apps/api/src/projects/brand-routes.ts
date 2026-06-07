import { Hono } from "hono";
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { existsSync, statSync, readdirSync } from "node:fs";
import path from "node:path";
import { requireAuth, type AuthVariables } from "../auth/middleware";
import { getOwnedProject, notFound, type ProjectRow } from "./owner";
import { getWorkspacePath, isSafePath } from "../files/utils";
import { guessMimeType } from "../files/mime";

// Port of the Brand Kit actions on ProjectViewSet: globals.css variable
// editing + custom font upload. Faithful to the Django regex logic.
export const brandRoutes = new Hono<{ Variables: AuthVariables }>();
brandRoutes.use("*", requireAuth);

const ALLOWED_FONT_EXTENSIONS = new Set([".woff2", ".woff", ".ttf", ".otf"]);
const FONT_FORMAT_MAP: Record<string, string> = {
  ".woff2": "woff2",
  ".woff": "woff",
  ".ttf": "truetype",
  ".otf": "opentype",
};
const MAX_FONT_SIZE = 5 * 1024 * 1024;

// Matches a full @import statement; [^)]+ so Google Fonts URLs with ';' match.
const IMPORT_RE = /@import\s+(?:url\(['"]?[^)]+['"]?\)|['"][^'"]+['"])\s*;/gm;

function globalsCssPath(projectId: string): string | null {
  const ws = getWorkspacePath(projectId);
  // Legacy django_nextjs layout.
  for (const sub of ["frontend/src/app/globals.css", "frontend/app/globals.css"]) {
    const p = path.join(ws, sub);
    if (existsSync(p)) return p;
  }
  // bun_monorepo: the visual artifact's stylesheet lives under artifacts/<name>/.
  const artifactsDir = path.join(ws, "artifacts");
  if (existsSync(artifactsDir)) {
    const candidates = [
      "src/app/globals.css",
      "app/globals.css",
      "src/globals.css",
      "src/index.css",
      "src/styles/globals.css",
    ];
    let entries: string[] = [];
    try {
      entries = readdirSync(artifactsDir);
    } catch {
      /* none scaffolded yet */
    }
    for (const dir of entries) {
      for (const c of candidates) {
        const p = path.join(artifactsDir, dir, c);
        if (existsSync(p)) return p;
      }
    }
  }
  return null;
}

function fontsDir(projectId: string): string {
  return path.join(getWorkspacePath(projectId), "frontend", "public", "fonts");
}

// Move all @import rules to the top, de-duplicated (CSS spec requirement).
function normalizeImports(css: string): string {
  const matches = css.match(IMPORT_RE);
  if (!matches) return css;
  let stripped = css.replace(IMPORT_RE, "").replace(/^\n+/, "");
  const unique = [...new Set(matches)];
  return unique.join("\n") + "\n\n" + stripped;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Per-project write serialization (replaces Django's threading.Lock).
const cssChains = new Map<string, Promise<unknown>>();
function withCssLock<T>(projectId: string, fn: () => Promise<T>): Promise<T> {
  const prev = cssChains.get(projectId) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  cssChains.set(
    projectId,
    next.catch(() => {}),
  );
  return next;
}

// ── globals.css ────────────────────────────────────────────────────────────

brandRoutes.on(["GET", "PATCH"], "/:id/globals-css/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  return c.req.method === "GET"
    ? getGlobalsCss(c, project)
    : updateGlobalsCss(c, project);
});

async function getGlobalsCss(c: any, project: ProjectRow) {
  const cssPath = globalsCssPath(project.id);
  if (!cssPath) {
    return c.json(
      { error: "globals.css not found. Project may still be setting up." },
      404,
    );
  }
  const css = await readFile(cssPath, "utf-8");
  const variables: Record<string, string> = {};
  const root = css.match(/:root\s*\{([^}]+)\}/);
  if (root) {
    for (const m of root[1]!.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
      variables[m[1]!] = m[2]!.trim();
    }
  }
  const darkVariables: Record<string, string> = {};
  const dark = css.match(/\.dark\s*\{([^}]+)\}/);
  if (dark) {
    for (const m of dark[1]!.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
      darkVariables[m[1]!] = m[2]!.trim();
    }
  }
  return c.json({ variables, dark_variables: darkVariables });
}

async function updateGlobalsCss(c: any, project: ProjectRow) {
  const cssPath = globalsCssPath(project.id);
  if (!cssPath) return c.json({ error: "globals.css not found." }, 404);

  const reqBody = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;

  return withCssLock(project.id, async () => {
    let css = await readFile(cssPath, "utf-8");
    const action = reqBody.action;
    let updated: string[] = [];
    const warnings: string[] = [];

    if (action === "add") {
      let variable = String(reqBody.variable ?? "").trim();
      const value = String(reqBody.value ?? "").trim();
      if (!variable || !value)
        return c.json({ error: "variable and value are required" }, 400);
      if (!variable.startsWith("--")) variable = `--${variable}`;
      if (new RegExp(`${escapeRe(variable)}\\s*:`).test(css)) {
        return c.json(
          { error: `${variable} already exists. Use updates to change it.` },
          400,
        );
      }
      css = css.replace(/:root\s*\{/, (m) => `${m}\n  ${variable}: ${value};`);
      css = css.replace(/\.dark\s*\{/, (m) => `${m}\n  ${variable}: ${value};`);
      updated = [variable];
    } else if (action === "delete") {
      const variable = String(reqBody.variable ?? "").trim();
      if (!variable) return c.json({ error: "variable is required" }, 400);
      css = css.replace(new RegExp(`\\s*${escapeRe(variable)}:\\s*[^;]+;`, "g"), "");
      updated = [variable];
    } else {
      const updates = (reqBody.updates ?? []) as Record<string, unknown>[];
      if (!updates.length)
        return c.json({ error: "updates list is required" }, 400);
      for (const upd of updates) {
        const variable = String(upd.variable ?? "").trim();
        const value = String(upd.value ?? "").trim();
        const importUrl = String(upd.import_url ?? "").trim();
        if (!variable || !value) continue;
        if (importUrl) {
          const importLine = `@import url('${importUrl}');`;
          if (!css.includes(importLine)) css = "\n" + importLine + css;
        }
        const pattern = new RegExp(`(${escapeRe(variable)}:\\s*)([^;]+)(;)`);
        if (pattern.test(css)) {
          css = css.replace(pattern, `$1${value}$3`);
          updated.push(variable);
        } else {
          warnings.push(`${variable} not found in globals.css — skipped`);
        }
      }
    }

    css = normalizeImports(css);
    await writeFile(cssPath, css, "utf-8");
    return c.json({ updated, warnings });
  });
}

// ── Fonts ────────────────────────────────────────────────────────────────────

// POST /api/projects/{id}/fonts/upload/
brandRoutes.post("/:id/fonts/upload/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);

  const body = await c.req.parseBody();
  const file = body.file;
  if (!(file instanceof File)) return c.json({ error: "No file provided." }, 400);

  const fontFamily = String(body.font_family ?? "").trim();
  const target = String(body.target ?? "sans").trim();
  if (!fontFamily) return c.json({ error: "font_family is required." }, 400);
  if (target !== "sans" && target !== "mono")
    return c.json({ error: 'target must be "sans" or "mono".' }, 400);
  if (file.size > MAX_FONT_SIZE) {
    return c.json(
      { error: `Font file too large. Maximum size is ${MAX_FONT_SIZE / (1024 * 1024)}MB.` },
      400,
    );
  }
  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED_FONT_EXTENSIONS.has(ext)) {
    return c.json(
      { error: `File type not allowed. Allowed: ${[...ALLOWED_FONT_EXTENSIONS].sort().join(", ")}` },
      400,
    );
  }

  let safeName = path.basename(file.name).replace(/[^\w.\-]/g, "_");
  if (!safeName || safeName.startsWith(".")) safeName = `font${ext}`;

  const dir = fontsDir(project.id);
  await mkdir(dir, { recursive: true });
  const dest = path.join(dir, safeName);
  if (!isSafePath(getWorkspacePath(project.id), dest)) {
    return c.json({ error: "Invalid file path." }, 400);
  }
  await writeFile(dest, Buffer.from(await file.arrayBuffer()));

  const fmt = FONT_FORMAT_MAP[ext] ?? "woff2";
  const fontFace =
    `@font-face {\n` +
    `  font-family: '${fontFamily}';\n` +
    `  src: url('/fonts/${safeName}') format('${fmt}');\n` +
    `  font-weight: 400;\n` +
    `  font-display: swap;\n` +
    `}`;
  const fallback = target === "mono" ? "monospace" : "sans-serif";
  const cssStack = `'${fontFamily}', ${fallback}`;
  const cssVariable = target === "mono" ? "--font-mono" : "--font-sans";

  const cssPath = globalsCssPath(project.id);
  if (cssPath) {
    await withCssLock(project.id, async () => {
      let css = await readFile(cssPath, "utf-8");
      if (!css.includes(`font-family: '${fontFamily}'`)) {
        css = "\n\n" + fontFace + "\n" + css;
      }
      const pattern = new RegExp(`(${escapeRe(cssVariable)}:\\s*)([^;]+)(;)`);
      if (pattern.test(css)) {
        css = css.replace(pattern, `$1${cssStack}$3`);
      } else {
        css = css.replace(/:root\s*\{/, (m) => `${m}\n  ${cssVariable}: ${cssStack};`);
      }
      css = normalizeImports(css);
      await writeFile(cssPath, css, "utf-8");
    });
  }

  return c.json(
    { family: fontFamily, css_stack: cssStack, variable: cssVariable, filename: safeName },
    201,
  );
});

// GET /api/projects/{id}/fonts/ — list.
brandRoutes.get("/:id/fonts/", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  const dir = fontsDir(project.id);
  if (!existsSync(dir)) return c.json([]);

  // Map filename → family by parsing @font-face blocks in globals.css.
  const families: Record<string, string> = {};
  const cssPath = globalsCssPath(project.id);
  if (cssPath && existsSync(cssPath)) {
    const css = await readFile(cssPath, "utf-8");
    const re =
      /@font-face\s*\{[^}]*?font-family:\s*'([^']+)'[^}]*?url\(['"]?\/fonts\/([^'")\s]+)['"]?\)[^}]*\}/gs;
    for (const m of css.matchAll(re)) families[m[2]!] = m[1]!;
  }

  const fonts = [];
  for (const fname of (await readdir(dir)).sort()) {
    const ext = path.extname(fname).toLowerCase();
    if (!ALLOWED_FONT_EXTENSIONS.has(ext)) continue;
    fonts.push({
      filename: fname,
      family: families[fname] ?? fname.replace(/\.[^.]+$/, ""),
      size: statSync(path.join(dir, fname)).size,
      format: FONT_FORMAT_MAP[ext] ?? "woff2",
    });
  }
  return c.json(fonts);
});

// GET /api/projects/{id}/fonts/files/{filename} — serve.
brandRoutes.get("/:id/fonts/files/:filename{.+}", async (c) => {
  const project = await getOwnedProject(c, c.req.param("id"));
  if (!project) return notFound(c);
  const filePath = path.join(fontsDir(project.id), c.req.param("filename"));
  if (!isSafePath(getWorkspacePath(project.id), filePath)) {
    return c.json({ error: "Invalid file path." }, 400);
  }
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    return c.json({ error: "File not found." }, 404);
  }
  return new Response(Bun.file(filePath), {
    headers: { "Content-Type": guessMimeType(filePath) },
  });
});
