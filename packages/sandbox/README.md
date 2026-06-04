# @deverse/sandbox

The workspace **runtime seam**. One interface (`Sandbox`), two drivers:

- **`SubprocessSandbox`** (open, default) — runs a generated **bun-monorepo** workspace as a
  host process tree under `DEVERSE_WORKSPACE_DIR`. No containers, localhost ports. Ships here.
- **`CloudSandbox`** — Podman + Traefik + multi-tenant. Lives in the private cloud-ops
  package (`@deverse/cloud`), loaded only in the hosted deployment. Not in this repo.

`apps/api` + `agent-core` depend on the **interface**, never a concrete driver.
`createSandbox(driver)` is the single selection point.

## The model

A workspace is a clone of [`deverse_workspace_base`](https://github.com/DEVERSE-APPS/deverse_workspace_base):
a `router.ts` (Bun.serve, reverse-proxies `/artifacts/<name>/` → each artifact's dev server)
plus `deverse.json` (the manifest). Each **artifact** is a clone of a per-type template
(`artifact-web` / `-api` / `-slides` / `-data-visualization`) whose `%%NAME%%` / `%%PORT%%` /
`%%BASE_PATH%%` placeholders are filled in at scaffold time.

```
project-<id>/
  router.ts            # patched to an allocated host port
  deverse.json         # { version, artifacts:[{id,type,path,localPort,...}], routerPort }
  artifacts/<name>/    # cloned template (its Vite/dev server runs on localPort)
  .deverse/*.log       # dev-server logs
```

Ports are allocated **host-globally** (router 3000+, Vite types 5173+, api 3001+),
skipping both manifest-claimed and actively-bound ports. Dev servers are detached via
`setsid` so the whole tree is killable on `teardown`.

## API

```ts
import { createSandbox } from "@deverse/sandbox";
const sandbox = createSandbox("local");

await sandbox.createWorkspace(projectId);                  // clone base, install, start router
const a = await sandbox.scaffoldArtifact(projectId,        // clone template → serve → register
  "webapp", "main-app");                                   // → { id, type, port, basePath }
await sandbox.getPreviewUrl(projectId);                    // http://localhost:<routerPort>/
await sandbox.exec(projectId, ["bun", "run", "build"]);
await sandbox.teardown(projectId);                         // kill processes + remove workspace
```

Plus `getProjectContext(projectId)` (the agent's `read_project_context`) and `readManifest(dir)`.

## Config (env, overridable)

| Var | Default |
|---|---|
| `DEVERSE_WORKSPACE_DIR` | `./.deverse-workspaces` |
| `DEVERSE_WORKSPACE_BASE_REPO` | `DEVERSE-APPS/deverse_workspace_base` |
| `DEVERSE_ARTIFACT_REPO_{WEBAPP,API,SLIDES,DASHBOARD}` | the matching `DEVERSE-APPS/artifact-*` |

Requires `git`, `bun`, and `setsid` on the host. Templates are cloned at runtime (never vendored).

## Checks

- `bun run test` — fast, no-network unit checks (manifest I/O, port allocation, name validation).
- `bun run --filter @deverse/api scaffold:check` — full end-to-end (clone → install → serve →
  canvas frame). Needs network; not in the default `test`.
