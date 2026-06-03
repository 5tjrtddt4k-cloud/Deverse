# @deverse/pathfinder-core

Pure JSX transform that injects build-time source location metadata into every JSX element. Framework-agnostic — no bundler or Next.js dependency. Used internally by `@deverse/pathfinder-next`.

---

## What it does

When the DEVERSE visual editor is active, every JSX element in user project source code gets two attributes injected **in memory during the build** — the original `.tsx`/`.jsx` files on disk are **never modified**:

```tsx
// Source file on disk (untouched):
<div className="hero">

// What the browser receives (injected in-memory by the build pipeline):
<div data-dev-id="src/app/page.tsx:42:8" data-component-name="div" className="hero">
```

The `data-dev-id` value is the literal file path + line + column. There is no hash, no mapping table, no second parse step needed. The metadata string **is** the source location.

---

## Why this approach

The old DEVERSE system ("OIDs") wrote `data-dev-id="a3f72b1"` hash attributes directly into source files on disk. This caused:

- Git history noise (every file the AI touched had injected attributes)
- Fragile IDs that broke whenever a line was added above an element
- A second full AST parse just to recover the original position from the hash

Pathfinder eliminates all of that. The transform is inspired by [Replit's `@replit/vite-plugin-cartographer`](https://github.com/replit/replit-code-exec) — same principle, adapted for Next.js/Webpack/Turbopack.

---

## API

### `transformJSX(source, options)`

```typescript
import { transformJSX } from '@deverse/pathfinder-core';

const result = transformJSX(sourceCode, {
    filePath: '/abs/path/to/src/app/page.tsx',  // absolute path to file
    root: '/abs/path/to/project',               // project root for relative path computation
    attribute: 'data-dev-id',                   // optional, this is the default
    componentAttribute: 'data-component-name',  // optional, this is the default
});

result.code  // transformed source string
result.map   // source map (MagicString SourceMap)
```

**What gets injected:**
- Every `JSXOpeningElement` gets `data-dev-id="path/file.tsx:line:col"`
- Every `JSXOpeningElement` gets `data-component-name="div"` (or the component/tag name)
- `<>` and `<React.Fragment>` are skipped (no real DOM node)
- Elements that already have `data-dev-id` are skipped (backwards compatibility with old OID projects)
- Files in `node_modules/` are skipped automatically by the loader layer (not here)

**On parse failure:** returns the original source unchanged — never fails the build.

### Metadata utilities

```typescript
import { parseMetadata, serializeMetadata, isPathfinderMetadata } from '@deverse/pathfinder-core';

// Parse a data-dev-id value back into components
parseMetadata('src/app/page.tsx:42:8')
// → { filePath: 'src/app/page.tsx', line: 42, col: 8 }

parseMetadata('src/app/page.tsx:42')
// → { filePath: 'src/app/page.tsx', line: 42, col: 0 }

parseMetadata('a3f72b1')  // old OID hash
// → null  (caller should fall back to legacy OID lookup)

// Serialize back to string
serializeMetadata({ filePath: 'src/app/page.tsx', line: 42, col: 8 })
// → 'src/app/page.tsx:42:8'

// Check if a value is new-style (contains '/' path separator)
isPathfinderMetadata('src/app/page.tsx:42:8')  // → true
isPathfinderMetadata('a3f72b1')                 // → false
```

`parseMetadata` returning `null` is the signal to fall back to the legacy OID system — this handles projects created before the Pathfinder migration.

---

## Implementation details

**Parser:** `@babel/parser` with `jsx`, `typescript`, and `decorators-legacy` plugins. Handles all `.tsx`/`.jsx` syntax including decorators.

**Injection:** [`magic-string`](https://github.com/rich-harris/magic-string) — string manipulation that preserves source maps correctly. Does NOT reformat code (unlike recast/prettier). The injected attributes are appended after the tag name using `s.appendLeft(node.name.end, ...)`.

**Source maps:** `s.generateMap({ hires: true })` — high-resolution source map so browser DevTools still shows the correct original line numbers despite the injected attributes.

---

## Build

```bash
cd packages/pathfinder-core
bun run build       # compiles TypeScript → dist/
```

`dist/` is committed to the repo because `@deverse/pathfinder-next` bundles it into `loader.js` via esbuild, and that bundle is what gets deployed to user containers. CI does not need a separate build step.

---

## Package structure

```
pathfinder-core/
├── src/
│   ├── index.ts      — transformJSX() main export
│   └── metadata.ts   — parseMetadata / serializeMetadata / isPathfinderMetadata
├── dist/             — compiled output (committed — used by pathfinder-next bundle)
├── package.json
└── tsconfig.json
```
