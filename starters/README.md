# starters/

The templates DEVERSE clones to build a user's project. Generated output is a **Bun
monorepo**: a `router` entry point plus on-demand *artifacts* (see the plan, §5).

Today these live in the `DEVERSE-APPS` GitHub org as separate repos. They will be
vendored or submoduled here during Phase 3 (agent core + workspace runtime):

| Template | Artifact type | Stack |
|---|---|---|
| `deverse_workspace_base` | (root / router) | `router.ts` entry point + Bun workspace root |
| `artifact-web` | `webapp` | React 19 + Vite + Tailwind 4 + shadcn |
| `artifact-api` | `api` | Hono + Bun |
| `artifact-data-visualization` | `dashboard` | Vite/React data-viz |
| `artifact-slides` | `slides` | Vite/React slide deck |

The agent scaffolds an artifact via `scaffold_artifact(type, name)`: clone template →
replace `%%NAME%%/%%PORT%%/%%BASE_PATH%%` → `bun install` → start dev server →
register in `deverse.json`.

> Licensing: starters ship **MIT** (the rest of the repo is Apache 2.0) so the apps
> users generate are fully unencumbered.
