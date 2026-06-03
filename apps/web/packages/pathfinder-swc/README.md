# pathfinder-swc

Rust/WebAssembly SWC plugin for DEVERSE Pathfinder. This is the **long-term Phase 3 implementation** — a native Turbopack plugin that injects `data-dev-id` source location attributes via SWC's AST visitor, compiled to `.wasm`.

> **Current status: scaffold / not active.**
> The active implementation is `@deverse/pathfinder-next` (Phase 2, `turbopack.rules` with `loader.js`). This package exists to track the Rust implementation and will be activated when Next.js/Turbopack's `experimental.swcPlugins` API becomes stable enough for production use.

---

## Why this exists

Turbopack's `turbopack.rules` API supports the webpack loader subset — loaders that receive source text and return transformed source text. This is what Phase 2 currently uses. However, it is not the native Turbopack extension point.

The proper Turbopack-native plugin API uses **SWC plugins** compiled to WebAssembly, registered via `experimental.swcPlugins` in `next.config.ts`. An SWC plugin operates at the AST level — no text parsing, no source maps to manually maintain — which is faster and more correct.

This package implements the same transform as `pathfinder-core` but in Rust, producing a `.wasm` binary that Next.js loads directly via its bundled SWC runtime.

---

## What it does

Same output as the JavaScript loader — injects `data-dev-id="file:line:col"` on every `JSXOpeningElement`:

```tsx
// Input (source file on disk — untouched):
<div className="hero">

// Output (in-memory, served to browser):
<div data-dev-id="src/app/page.tsx:42:8" className="hero">
```

The Rust visitor (`PathfinderVisitor`) uses `source_map.lookup_char_pos(node.span.lo)` to get the exact source position from SWC's span system — no Babel parsing, no `magic-string`. SWC already has the AST, so this is zero-cost compared to the JS loader which re-parses every file.

---

## Why it's not active yet

### The swc_core version pinning problem

SWC plugins must be compiled against the **exact** `swc_core` version bundled inside the `@next/swc` native binary. If there is even a minor version mismatch, the plugin fails to load at runtime with a WASM ABI error.

The current pin in `Cargo.toml` is:
```toml
swc_core = { version = "=52.0.0", ... }
```

This targets **Next.js 16.1.6** (`@next/swc 16.1.6`, `swc_plugin_runner = 23.0.0`). If Next.js is upgraded, the pin must be updated and the plugin recompiled.

To verify the correct pin for a new Next.js version:
```bash
strings node_modules/@next/swc-linux-x64-gnu/next-swc.linux-x64-gnu.node | grep swc_plugin_runner
```
Then cross-reference the `swc_plugin_runner` version against the `swc_core` compatibility table.

### The `experimental.swcPlugins` instability

As of Next.js 16, `experimental.swcPlugins` works but is still marked experimental. There have been breaking changes between Next.js minor versions. Phase 2 (`turbopack.rules`) is more stable for production — it will not silently break on a Next.js patch update.

### When to activate

Switch from Phase 2 → Phase 3 when:
1. `experimental.swcPlugins` is stabilized (removed from `experimental`)
2. The `swc_core` version has been stable across at least 2-3 Next.js minor versions
3. The plugin has been tested in a real user sandbox end-to-end

---

## Registration (when active)

`withPathfinder.js` would switch to:

```javascript
// Phase 3 withPathfinder (not yet active)
experimental: {
    swcPlugins: [
        ['./.deverse/pathfinder-swc/plugin.wasm', { root: process.cwd() }]
    ]
}
```

Container start command becomes simply `bunx next dev --port {port}` — no `--webpack` flag, no `turbopack.rules`, fully native Turbopack.

---

## Build

Requires Rust with the `wasm32-wasi` target:

```bash
rustup target add wasm32-wasi
cd packages/pathfinder-swc
cargo build-wasi --release
# Output: target/wasm32-wasi/release/pathfinder_swc.wasm
# Copy to dist/ as plugin.wasm
cp target/wasm32-wasi/release/pathfinder_swc.wasm ../pathfinder-next/dist/plugin.wasm
```

> **Do not commit `plugin.wasm` to git** — it is in `.gitignore`. The `.wasm` binary is ~2MB and changes on every Rust toolchain update. It gets deployed to `/opt/deverse/pathfinder-next/` by the CI deploy script.

The `target/` directory is also in `.gitignore` (Rust build output — can be hundreds of MB).

---

## Tests

Fixture-based tests using `swc_core::ecma::transforms::testing`:

```bash
cargo test
```

Tests run the `PathfinderVisitorNull` (no WASM host, positions always `0:0`) against files in `tests/fixture/*/input.tsx` and diff against `tests/fixture/*/output.tsx`. This validates the attribute injection logic. Actual line/col values are validated by integration tests in a real user sandbox.

---

## swc_core version history

| Next.js version | `@next/swc` | `swc_plugin_runner` | `swc_core` pin |
|---|---|---|---|
| 16.1.6 | 16.1.6 | 23.0.0 | `=52.0.0` |

Update this table when bumping Next.js and recompiling.

---

## Package structure

```
pathfinder-swc/
├── src/
│   └── lib.rs                        — SWC plugin (PathfinderVisitor + PathfinderVisitorNull for tests)
├── tests/
│   └── fixture/
│       └── basic/
│           ├── input.tsx             — test input
│           └── output.tsx            — expected output
├── Cargo.toml                        — swc_core pin, release profile (opt-level="s", LTO, strip)
├── Cargo.lock                        — committed (locked deps for reproducible builds)
├── package.json                      — placeholder for npm metadata
└── .gitignore                        — excludes target/ and plugin.wasm
```
