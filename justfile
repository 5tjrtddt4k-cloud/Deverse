# DEVERSE — common tasks. Run `just` to list. These wrap bun/turbo; you can also
# use the equivalent `bun run` scripts directly if you don't have `just` installed.

set shell := ["bash", "-cu"]

# List available recipes
default:
    @just --list

# Install all workspace dependencies
install:
    bun install

# Run everything (api + web) via turbo
dev:
    bun run dev

# Run only the api
dev-api:
    cd apps/api && bun run dev

# Run only the web app
dev-web:
    cd apps/web && bun run dev

# Type-check all workspaces
check-types:
    bun run check-types

# Lint all workspaces
lint:
    bun run lint

# Bring up the local stack (postgres + api + web) in containers
up:
    docker compose -f infra/docker/docker-compose.yml up --build

down:
    docker compose -f infra/docker/docker-compose.yml down

# Phase 2: generate OpenAPI types + typed sdk from the api
gen-types:
    @echo "TODO(Phase 2): generate OpenAPI -> TS types into apps/web/src/types/api.ts"

gen-sdk:
    @echo "TODO(Phase 2): generate the typed @deverse/sdk client from the api's OpenAPI"
