# @deverse/pathfinder-next

Next.js adapter for DEVERSE Pathfinder. Delivers `data-dev-id` source location injection into user project containers via a `next.config.ts` wrapper (`withPathfinder`).

This package is the **delivery mechanism** — it takes the core transform from `@deverse/pathfinder-core` and wires it into the Next.js build pipeline. It is **not installed via npm**. The backend copies the built artifacts directly into each user's project sandbox.

---

## How it gets into user projects

The backend service (`preload_injection.py`) copies two files from this package's `dist/` into every user project at setup time:

```
User project sandbox:
  .deverse/
    pathfinder-next/
      loader.js           ← esbuild bundle of loader.ts + pathfinder-core (self-contained)
      withPathfinder.js   ← next.config wrapper (no external requires)
```

Then `patch_next_config()` wraps the user's `next.config.ts`:

```typescript
// Added to user's next.config.ts by DEVERSE setup:
const { withPathfinder } = require('./.deverse/pathfinder-next/withPathfinder.js');
export default withPathfinder(nextConfig);
```

From that point on, whenever `next dev` runs with `DEVERSE_EDITOR=true`, Pathfinder is active.

---

## Two phases

The active phase is controlled by the `DEVERSE_PATHFINDER_PHASE` environment variable in the container.

### Phase 2 — Turbopack (default, `DEVERSE_PATHFINDER_PHASE=2`)

```
Container command:  bunx next dev --port 3000
Loader registered:  turbopack.rules  (Turbopack's native webpack-loader-subset API)
Start command:      no --webpack flag needed
HMR speed:          Full Turbopack speed
```

`withPathfinder` adds to `nextConfig.turbopack.rules`:

```javascript
'**/*.{jsx,tsx}': {
    loaders: [{ loader: loaderPath, options: { root: process.cwd() } }],
    // No 'as' field — Turbopack infers type from original extension.
    // 'as: *.tsx' caused double-extension bug (app-sidebar.tsx.tsx).
}
```

The webpack `fn` is removed from the returned config when in Phase 2 — keeping it causes a Next.js 16 warning about webpack config being ignored in Turbopack mode.

### Phase 1 — Webpack (`DEVERSE_PATHFINDER_PHASE=1`)

```
Container command:  bunx next dev --webpack --port 3000
Loader registered:  config.module.rules  (standard webpack loader, enforce: 'pre')
Use when:           Turbopack has compatibility issues with a specific project
```

`withPathfinder` adds to the webpack config:

```javascript
{
    test: /\.[jt]sx$/,
    exclude: /node_modules/,
    enforce: 'pre',
    use: [{ loader: loaderPath, options: { root: process.cwd() } }],
}
```

`enforce: 'pre'` ensures Pathfinder runs before any other loaders (e.g. Babel, SWC) — attributes are injected before the file is compiled so they survive TypeScript stripping.

> **Note on `PreloadInjectPlugin`:** `withPathfinder.js` contains a `PreloadInjectPlugin` class in Phase 1. This plugin hooks into `compilation.processAssets` attempting to inject the preload `<script>` tag into `.html` webpack assets. **It is dead code** — Next.js App Router renders HTML server-side per request and does not emit `.html` webpack assets. The preload script is delivered by the backend setup step instead (see `preload_injection.py`). The plugin will be removed in a future cleanup.

---

## The loader (`loader.ts` / `loader.js`)

`loader.ts` is a standard webpack loader that calls `transformJSX()` from `@deverse/pathfinder-core`:

```typescript
export default function pathfinderLoader(source: string): void {
    const callback = this.async();
    const result = transformJSX(source, { filePath: this.resourcePath, root });
    callback(null, result.code, result.map);
}
```

**The built `loader.js` is a self-contained esbuild bundle** — `pathfinder-core` and all its dependencies (`@babel/parser`, `@babel/traverse`, `magic-string`) are inlined into the single file. This is critical because `loader.js` runs inside a user's container where DEVERSE's `node_modules` are not available.

Turbopack also uses `loader.js` directly via `turbopack.rules` — Turbopack supports the subset of webpack loader API that returns JavaScript, which is exactly what this loader does.

---

## Preload script delivery

`withPathfinder` does **not** deliver `__deverse_preload.js` (the Penpal bridge). That is handled by the backend setup:

- `copy_preload_script()` — copies `__deverse_preload.js` to the user's `public/` folder
- `inject_preload_script_reference()` — injects `<script src="/__deverse_preload.js">` into `layout.tsx`

This is required for both Phase 1 and Phase 2. The Turbopack API has no equivalent of Vite's `transformIndexHtml` hook, so there is currently no way to inject the script tag without touching user files. This will be resolved when Turbopack exposes an HTML modification API.

---

## Build

```bash
cd packages/pathfinder-next
bun run build       # runs scripts/bundle-loader.mjs via esbuild + tsc for types
```

`bundle-loader.mjs` uses esbuild with `bundle: true` to produce the self-contained `dist/loader.js`. `dist/withPathfinder.js` is copied directly from `src/` — it uses only Node built-ins (`fs`, `path`) and requires no compilation.

`dist/` is committed to the repo. The backend reads from `DEVERSE_PATHFINDER_DIST_PATH` (defaults to `deverse_frontend/packages/pathfinder-next/dist/` on dev, `/opt/deverse/pathfinder-next/` in production).

---

## Switching phases

Backend `.env`:
```
DEVERSE_PATHFINDER_PHASE=2   # default — Turbopack
DEVERSE_PATHFINDER_PHASE=1   # fallback — Webpack (--webpack flag)
```

The backend reads this env var and passes it to the container environment. `withPathfinder.js` reads it at Next.js config time. `frontend_setup.py` also reads it to decide whether to pass `--webpack` to the `next dev` command.

---

## Package structure

```
pathfinder-next/
├── src/
│   ├── loader.ts         — webpack loader (calls pathfinder-core transformJSX)
│   ├── withPathfinder.js — next.config wrapper (Phase 1 webpack + Phase 2 turbopack.rules)
│   └── index.ts          — re-exports for TypeScript consumers
├── scripts/
│   └── bundle-loader.mjs — esbuild bundle script for self-contained loader.js
├── dist/                 — built artifacts (committed — backend copies these to sandboxes)
│   ├── loader.js         — self-contained esbuild bundle (no external deps)
│   └── withPathfinder.js — copied from src/ (no build needed)
├── package.json
└── tsconfig.json
```
