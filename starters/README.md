# starters/ — template registry (templates live in external repos)

DEVERSE builds a user's project as a **Bun monorepo**: a `router` entry point plus
on-demand *artifacts* (see the plan, §5). The agent scaffolds an artifact via
`scaffold_artifact(type, name)`: **`git clone` the template → replace
`%%NAME%%/%%PORT%%/%%BASE_PATH%%` → `bun install` → start dev server → register in
`deverse.json`.**

**The templates are intentionally NOT vendored into this repo** — they live as separate
public GitHub repos and are cloned at runtime. This keeps the monorepo lean and lets the
templates version independently of DEVERSE.

| Template repo (`DEVERSE-APPS` org) | Artifact type | Stack |
|---|---|---|
| `deverse_workspace_base` | (root / router) | `router.ts` entry point + Bun workspace root |
| `artifact-web` | `webapp` | React 19 + Vite + Tailwind 4 + shadcn |
| `artifact-api` | `api` | Hono + Bun |
| `artifact-data-visualization` | `dashboard` | Vite/React data-viz |
| `artifact-slides` | `slides` | Vite/React slide deck |

**Self-host note:** the template repo URLs are **configurable** (env / config), so a
self-hoster can fork the templates and point DEVERSE at their own forks or mirrors —
DEVERSE doesn't hard-depend on the `DEVERSE-APPS` org being reachable.

**Licensing:** each template repo ships **MIT** (the DEVERSE tool is Apache 2.0) so the
apps users generate are fully unencumbered. This folder is just the registry/index; the
`LICENSE` here records that MIT intent for generated output.
