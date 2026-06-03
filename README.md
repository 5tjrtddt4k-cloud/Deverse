# DEVERSE

An AI agent that builds full-stack web apps from a description — and lets you edit
the result visually, on an infinite canvas, like a design tool.

This repository is the **source-available, all-TypeScript rebuild** of DEVERSE
(licensed under the Elastic License 2.0 — free to self-host and use; you just can't
resell it as a hosted service). The product already exists and runs in production
(originally a Django + Next.js stack); this monorepo re-implements it in one language
so it can be self-hosted and contributed to. It is **early — the scaffold and skeleton
are being built now.**

## What it does (target)

- Describe an app in chat → agents plan, build, and run it.
- Output is a **Bun monorepo**: a `router` entry point plus on-demand *artifacts*
  (web app, API, dashboard, slides) — all TypeScript (React/Vite + Hono).
- Edit the running app visually: select elements, tweak styles, see live preview.
- Self-host locally with just Node + Bun + an LLM API key. No containers required.

## Repo layout

```
apps/
  web/          Next.js frontend (the editor + dashboard)
  api/          Hono backend (agents, projects, files, auth)
packages/
  agent-core/   agent graph, tools, prompts (LangGraph)
  sandbox/      workspace runtime — one interface, local + cloud drivers
  contracts/    Zod schemas shared by api + web (single source of truth)
  themes/       theme presets + design engine
  sdk/          typed API client (generated)
starters/       the artifact templates the agent scaffolds
```

It's **one repo, one product** — everything you need to run DEVERSE is here. The
hosted offering differs only operationally (managed infra, managed LLM credits, team
features), not in withheld source. Behavior that differs between local and hosted
(e.g. the workspace runtime) sits behind a single interface with a `local` default.

## Stack

Bun · Turborepo · TypeScript · Next.js · Hono · Drizzle (SQLite local / Postgres cloud)

## Develop

```sh
bun install
bun run dev        # all apps + packages
bun run lint
bun run check-types
```

Requires [Bun](https://bun.sh) ≥ 1.2 and Node ≥ 18.

## Status

Phase 1: monorepo scaffold. Backend rewrite, agent core, and the visual editor are
being ported from the existing codebase. Not yet usable end to end.

## License

DEVERSE is **source-available under the [Elastic License 2.0](./LICENSE)** — use,
modify, and self-host freely (including commercially for your own work); you may not
offer it to others as a hosted/managed service. The `starters/` templates and the
**apps DEVERSE generates for you are [MIT](./starters/LICENSE)** — fully yours,
unencumbered. Contributions require a quick [CLA](./CONTRIBUTING.md).
