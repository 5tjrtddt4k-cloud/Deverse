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
- Run `bun run check-types` before pushing.
- Be kind. We follow a standard code of conduct.

## What to work on

Look for issues labeled `good first issue`. For anything larger, open an issue
to discuss the approach before writing code, so we can align early.
