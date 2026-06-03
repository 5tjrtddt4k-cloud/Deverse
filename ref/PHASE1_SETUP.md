# DEVERSE OSS Monorepo — Phase 1 Setup (Reference)

> What was built, how, and why — the canonical record of the Phase 1 scaffold of the
> open-source, all-TypeScript DEVERSE monorepo. Read this to understand the repo
> before extending it.

**Repo:** `/home/nova/DEVERSE/deverse` · **Created:** 2026-06-03 · **Phase:** 1 (scaffold)
**Status:** walking skeleton — boots end to end, no product logic yet.

---

## 1. Context

DEVERSE already exists in production (Django + Next.js). This is the **new repository**
that re-implements it as an **all-TypeScript modular monorepo** so it can be
open-sourced and self-hosted. **Guiding rule: replicate the existing logic and
architecture — do not redesign.** The existing `deverse_backend` / `deverse_frontend`
are the reference spec.

Full strategy + design: `../../docs/oss/TYPESCRIPT_OSS_MONOREPO_PLAN.md`.
Feature split: `../../docs/oss/OSS_DECISIONS.md`.

**Locked decisions:** Bun + Turborepo · Hono (api) · Drizzle (SQLite local / Postgres
cloud) · **Apache 2.0** (tool) + MIT (starters/output) · everything open including all
themes + all prompts. The only private code is the **cloud-ops layer (multi-tenant
infra + billing)** in a separate private repo — see §13/§14 of the plan.

---

## 2. What "Phase 1" delivers (and deliberately does not)

**Goal:** a *walking skeleton* — the empty monorepo that boots end to end and proves
every wire (workspaces, task graph, env, the shared-type pipeline, the OSS/SaaS seam)
**before** any real logic is ported.

Delivered:
- Bun workspace + Turborepo task graph.
- `apps/api` — minimal Hono server with `/health` validated against shared schemas.
- `apps/web` — the existing Next.js frontend imported as-is (renamed `@deverse/web`).
- `packages/*` — the shared packages, real where cheap (contracts, themes), stubbed
  where they belong to later phases (agent-core, sdk).
- The **OSS/SaaS seam** (`@deverse/sandbox`) wired from day one.
- infra (Docker + compose), `justfile`, `.env.example`.

NOT done in Phase 1 (by design): no Django logic ported, no Drizzle schema/DB, no
agent implementation, no template vendoring. Those are Phases 2–4.

> **On the private cloud-ops layer:** the open repo is the **whole product** (Apache) —
> everything a person/team self-hosts, including all themes and all prompts. The only
> code that is *not* public is the **cloud-operations layer** (multi-tenant Podman/
> Traefik/EFS orchestration + billing/Stripe + managed-inference proxy) that runs
> `deverse.app`. That lives in a **separate private repo** (`@deverse/cloud`) which
> *depends on* the public packages — a one-way dependency, the Vercel/Supabase pattern.
> It is operational infra (tied to our cloud + secrets), not a withheld product feature,
> and it's only built when we productionize the hosted SaaS (well after the product).
> Phase 1 already installed the runtime seam it plugs into (`@deverse/sandbox` interface
> + `container.ts` mount point). Full design: `../../../docs/oss/TYPESCRIPT_OSS_MONOREPO_PLAN.md`
> §13/§14.

---

## 3. How it was built (official scaffolders, not hand-rolled)

| Step | Command |
|---|---|
| Monorepo base | `bunx create-turbo@latest deverse --package-manager bun --skip-install` |
| Prune | removed example `apps/docs`, demo `apps/web`, `packages/ui` |
| API | `bun create hono@latest api --template bun --pm bun --install` |
| Packages | `bun init -y` in each of `contracts, sandbox, agent-core, themes, sdk` |
| Web | `rsync` `deverse_frontend` → `apps/web` (excluding `node_modules`, `.next`, `.git`, Rust `target/`, lockfiles) |
| Tooling | `just` installed via official installer to `~/.local/bin` |

Then: renamed scopes to `@deverse/*`, wrote package contents, repointed tsconfigs to a
Bun-native base, wired the root workspace, installed, and verified.

---

## 4. Final structure

```
deverse/
├─ apps/
│  ├─ api/                      # @deverse/api — Hono on Bun
│  │  └─ src/
│  │     ├─ index.ts            #   GET / and GET /health (validated via @deverse/contracts)
│  │     ├─ container.ts        #   composition root; picks the sandbox driver; private cloud-ops mount point
│  │     └─ config/env.ts       #   Zod-validated env (SQLite + local-sandbox defaults)
│  └─ web/                      # @deverse/web — existing Next.js frontend (as-is)
│     └─ packages/pathfinder-*  #   nested @deverse/pathfinder-{core,next,swc} (kept)
├─ packages/
│  ├─ contracts/                # @deverse/contracts — shared Zod schemas (health, project)
│  ├─ sandbox/                  # @deverse/sandbox — the OSS/SaaS runtime seam
│  ├─ themes/                   # @deverse/themes — 12 CSS presets + manifest + registry
│  ├─ agent-core/               # @deverse/agent-core — agent brain (Phase 3 skeleton)
│  ├─ sdk/                      # @deverse/sdk — typed api client (Phase 2 skeleton)
│  ├─ typescript-config/        # @deverse/typescript-config — shared tsconfig bases (incl. bun.json)
│  └─ eslint-config/            # @deverse/eslint-config
├─ infra/docker/                # Dockerfile.api, Dockerfile.web, docker-compose.yml
├─ starters/                    # README — the 5 artifact templates (vendored in Phase 3)
├─ ref/                         # this document
├─ package.json                 # workspaces: apps/*, apps/web/packages/*, packages/*
├─ turbo.json · justfile · .env.example · .gitignore · README.md · LICENSE (Apache 2.0)
```

---

## 5. The packages (what each is for)

| Package | Role | Phase 1 state |
|---|---|---|
| `@deverse/contracts` | **Shared Zod schemas** = single source of truth for request/response shapes. api validates with them; web/sdk consume the inferred types. Kills front/back drift. | Real: `health`, `project` schemas |
| `@deverse/sandbox` | **The runtime seam.** One `Sandbox` interface; `createSandbox(driver)` returns `SubprocessSandbox` (local, default) or throws for `cloud` (the `CloudSandbox` lives in the private `@deverse/cloud` repo, absent here). | Interface + local stub + selector |
| `@deverse/themes` | All 12 theme CSS presets + `manifest.json` + a `registry`. All themes are open — no premium/paid tier. | Real presets + registry |
| `@deverse/agent-core` | The agent brain: LangGraph graph, tools (incl. `scaffold_artifact`), prompts, prompt-resolver. Ports from the backend in Phase 3. | Skeleton |
| `@deverse/sdk` | Generated typed api client for `web → api`. Generated from the api's OpenAPI (from contracts) in Phase 2. | Stub client (typed `health()`) |
| `@deverse/typescript-config` | Shared tsconfig bases. `base.json` (publish/NodeNext, from create-turbo) and **`bun.json`** (bundler resolution, `noEmit`, `types: []`) used by all internal Bun packages. | — |
| `@deverse/eslint-config` | Shared ESLint config. | — |

---

## 6. How the wires connect (the walking skeleton)

```
@deverse/contracts ──(schemas)──▶ apps/api  (validates /health)
        │                              │
        └──(inferred types)──▶ @deverse/sdk ──▶ apps/web
@deverse/sandbox ──(Sandbox interface)──▶ apps/api/container.ts (createSandbox)
```

- The api's `/health` builds its response with `HealthSchema.parse(...)` from
  `@deverse/contracts` — so the api↔contracts wire is proven, using the *same* schema
  web/sdk will consume.
- `apps/api/container.ts` calls `createSandbox(env.SANDBOX_DRIVER)` — the runtime seam
  is wired before any feature needs it. `local` works; `cloud` intentionally throws
  (the private `@deverse/cloud` package is not part of this repo).
- Env is parsed/validated once at boot via Zod (`config/env.ts`).

---

## 7. Verification (done)

- `bun install` → 397 packages, workspace resolves cleanly.
- `bun run start` (api) → boots on `:8080`.
- `GET /health` → `{"status":"ok","service":"@deverse/api","version":"0.0.0","uptimeSeconds":…}`
  (schema-validated).
- `tsc --noEmit` → **clean across all 6 workspaces** (`apps/api` + 5 packages).

### tsconfig note (why a Bun base exists)
create-turbo's `base.json` uses `NodeNext` resolution (for *publishable* libraries),
which demands `.js` import extensions and pulls in all ambient `@types/*`. Our internal
packages are run directly by Bun (no emit), so they extend `bun.json`:
`moduleResolution: bundler`, `allowImportingTsExtensions`, `noEmit`, `types: []`.
`apps/api` adds `types: ["bun"]`; `@deverse/sdk` adds the `DOM` lib (it uses `fetch`).

---

## 8. Commands

```sh
bun install            # or: just install
bun run dev            # all apps + packages via turbo  (just dev)
cd apps/api && bun run dev      # api only        (just dev-api)
cd apps/web && bun run dev      # web only        (just dev-web)
bun run check-types    # turbo type-check
just up                # docker compose: postgres + api + web
```

Prereqs: Bun ≥ 1.2, Node ≥ 18. `just` optional (every recipe has a `bun run` equivalent).

---

## 9. Git history (Phase 1)

Local only — no remote yet. Conventional commits:

```
chore: scaffold monorepo base with create-turbo
docs: add DEVERSE project README
chore: remove create-turbo example apps and ui package
chore: ignore rust target, tsbuildinfo, and local workspaces
refactor(config): adopt @deverse scope for shared config packages
feat(packages): add contracts schemas and sandbox runtime seam
feat(packages): add themes, agent-core, and sdk
feat(api): add Hono backend with health endpoint and env config
feat(web): import existing frontend as @deverse/web
fix(config): use bundler module resolution for bun-native packages
chore: add infra, justfile, env example, and starters
docs(ref): add Phase 1 setup reference
```

---

## 10. What's next (Phase 2)

Port the CRUD backend from the existing Django apps into `apps/api`:
projects, users, auth, files, github, data-import — Drizzle schema mirroring the
current models, Zod contracts per endpoint, OpenAPI → generate `@deverse/sdk`, then
point `apps/web` at the SDK. Agent core + workspace runtime is Phase 3.
See `../../docs/oss/TYPESCRIPT_OSS_MONOREPO_PLAN.md` §11.
