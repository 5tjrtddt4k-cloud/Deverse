# Contributing to DEVERSE

Thanks for your interest in contributing! This guide covers how to get set up,
how we work, and the one legal step (the CLA) we ask of every contributor.

## Quick start

```sh
bun install
bun run dev          # all apps + packages
cd apps/api && bun run dev   # api only
cd apps/web && bun run dev   # web only
bun run check-types
```

Requires Bun ≥ 1.2 and Node ≥ 18. See `ref/PHASE1_SETUP.md` for the repo layout
and how the pieces fit together.

## Contributor License Agreement (CLA) — please read

Before we can merge your first pull request, you'll be asked to sign our CLA
(handled automatically by a bot on the PR — it takes one click).

**Why:** the CLA confirms you have the right to contribute your code and grants
DEVERSE the right to license it — including the ability to **relicense the
project in the future** (for example, to a more permissive open-source license).
Without this, the project could never change its license, because every past
contributor would have to individually agree. The CLA keeps that door open and
protects both you and the project.

Signing the CLA does **not** take away your rights to your own code — you keep
copyright; you grant us a broad license to use and relicense it within DEVERSE.

## License of contributions

- The DEVERSE application (this repository) is licensed under the
  **Elastic License 2.0** (source-available — see `LICENSE`). Contributions to
  it are made under those terms via the CLA.
- The `starters/` templates and generated user output are **MIT** (see
  `starters/LICENSE`). Contributions there are made under MIT.

## How we work

- **Conventional Commits** (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:` …).
- One concern per PR; keep commits atomic and messages specific.
- Run `bun run check-types` before pushing.
- Be kind. We follow a standard code of conduct.

## What to work on

Look for issues labeled `good first issue`. For anything larger, open an issue
to discuss the approach before writing code, so we can align early.
