# @deverse/api

The DEVERSE backend — a [Hono](https://hono.dev) server on [Bun](https://bun.sh),
a faithful TypeScript port of the original Django backend. Persistence is
[Drizzle ORM](https://orm.drizzle.team) over SQLite locally (Postgres in cloud).

## Run

```sh
bun run dev      # hot-reload server on http://localhost:8080
bun run start    # no hot reload
```

Config is read from the environment and validated at boot (see `src/config/env.ts`);
every value has a local-dev default, so no `.env` is required to start.

## Database

```sh
bun run db:generate   # generate a migration from src/db/schema/*
bun run db:migrate    # apply migrations to the configured DATABASE_URL
bun run db:check      # smoke test: create + read a project row
```

The Drizzle schema in `src/db/schema/` mirrors the Django models exactly
(snake_case columns, original table names) for contract parity.

## Auth

`src/auth/` ports `apps/authentications` from Django — email/password register +
login, SimpleJWT-compatible access/refresh tokens, email verification, OAuth
(Google/GitHub), and the short-lived SSE token. Cookies, JSON shapes, and token
claims match the Django contract so the existing frontend works unchanged. The
email backend is pluggable; the local default (`console`) prints the verification
link to stdout.

```sh
bun run auth:check    # end-to-end smoke test of the full auth flow
```

## Test

```sh
bun run test          # db:migrate + db:check + auth:check
```

From the repo root: `bun run test --filter '@deverse/api'`.
