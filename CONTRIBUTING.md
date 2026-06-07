# Contributing to DEVERSE

Thanks for your interest in contributing! This guide covers how to get set up,
how we work, and the one lightweight step (a DCO sign-off) we ask of every contributor.

## Quick start

```sh
bun run setup        # install deps + create apps/{api,web}/.env + migrate the DB
bun run dev          # all apps (api :8080 + web :3000)
bun run check-types  # type-check every workspace
bun run test         # smoke checks across workspaces (turbo fan-out)
```

Add one LLM key to `apps/api/.env` to exercise the agent (see the README Quick start).
Run a single workspace with a filter, e.g. `bun run test --filter '@deverse/api'`.
Requires Bun ≥ 1.2 and Node ≥ 18. See `ref/PHASE1_SETUP.md` for the repo layout
and how the pieces fit together.

## Signing off your commits (DCO)

We use the [Developer Certificate of Origin](https://developercertificate.org/) —
a lightweight, one-line sign-off that confirms you wrote (or have the right to
contribute) the code. No paperwork, no bot account; just add `-s` to your commit:

```sh
git commit -s -m "feat(api): add ..."
```

This appends a `Signed-off-by: Your Name <you@example.com>` trailer. That's all we
need. (Apache 2.0 already grants the project the right to use your contribution
under the same license — Section 5 — so there's no CLA to sign.)

## License of contributions

- The DEVERSE application (this repository) is licensed under the **Apache
  License 2.0** (see `LICENSE`). By contributing, you agree your contributions are
  licensed under Apache 2.0 (per its Section 5).
- The `starters/` templates and generated user output are **MIT** (see
  `starters/LICENSE`). Contributions there are made under MIT.

## How we work

- **Conventional Commits** (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:` …).
- One concern per PR; keep commits atomic and messages specific.
- Run `bun run check-types` **and** `bun run test` before pushing.
- API request/response shapes are defined once in `@deverse/contracts` (Zod) and
  consumed by both `apps/api` and `apps/web` — add a schema there, don't hand-write
  types on either side.
- Be kind. We follow a standard code of conduct.

## What to work on

Start with [`docs/GOOD_FIRST_ISSUES.md`](./docs/GOOD_FIRST_ISSUES.md) or issues labeled
`good first issue`. For anything larger, open an issue to discuss the approach before
writing code, so we can align early.
