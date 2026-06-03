# Preload Module

DOM introspection and manipulation for the visual editor iframe.

## Purpose

This module runs inside the user's preview iframe via Penpal, providing the editor with DOM information and enabling visual manipulation without modifying source files directly.

## Key Files

| File | Purpose |
|------|---------|
| `dom.ts` | DOM traversal and LayerNode tree generation |
| `styles.ts` | Computed styles extraction and dynamic injection |
| `events.ts` | Click, hover, drag event handling |
| `index.ts` | Penpal connection and method exposure |
| `safeOperations.ts` | Error-safe DOM operation wrappers |

## How It Works

1. **Injection**: Preload script is injected into the user's Next.js app
2. **Connection**: Establishes Penpal bridge with editor parent
3. **DOM Sync**: Processes DOM into LayerNode tree for Layers panel
4. **Events**: Forwards user interactions to editor
5. **Visual Updates**: Applies temporary style changes during editing

## Key Functions

### DOM Processing
```typescript
import { processDom, expandNode } from '@/lib/preload';

// Get full DOM tree (with depth limit and viewport culling)
const tree = processDom();

// Expand a collapsed node (lazy loading)
const node = expandNode('abc123');
```

### Style Operations
```typescript
import { getComputedStyles, applyStyle, clearStyleCache } from '@/lib/preload';

// Get styles for an element
const styles = getComputedStyles('abc123');

// Apply temporary visual change
applyStyle('abc123', 'backgroundColor', 'red');

// Clear cached styles
clearStyleCache();
```

### Safe Operations
```typescript
import { safeOperation, safeGetRect } from '@/lib/preload/safeOperations';

// Wrap risky DOM operations
const rect = safeGetRect('[data-dev-id="abc123"]');
```

## Performance Optimizations

- **Depth Limiting**: MAX_DEPTH = 50 levels
- **Viewport Culling**: Off-screen elements skipped after depth 3
- **Style Caching**: 1-second TTL to reduce getComputedStyle calls
- **Debounced Mutations**: 200ms debounce (max 5 updates/sec)

## Architecture

```
┌─────────────────────────────────────┐
│         Editor (Parent)             │
│  ┌─────────────────────────────┐    │
│  │      Penpal Bridge          │    │
│  └────────────┬────────────────┘    │
└───────────────┼─────────────────────┘
                │
┌───────────────┼─────────────────────┐
│  Preview      │  (Child iframe)     │
│  ┌────────────▼────────────────┐    │
│  │      Preload Script         │    │
│  │  ┌───────┐ ┌───────┐        │    │
│  │  │ dom.ts│ │styles │        │    │
│  │  └───────┘ └───────┘        │    │
│  └─────────────────────────────┘    │
└─────────────────────────────────────┘
```
