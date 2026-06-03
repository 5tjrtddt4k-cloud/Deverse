# Parser Module

AST parsing and code transformation for the DEVERSE visual editor.

## Overview

This module provides functions for:
- **OID Generation**: Creating unique identifiers for JSX elements
- **OID Mapping**: Linking OIDs to source code locations  
- **Code Transformation**: Modifying AST based on visual edits
- **Error Handling**: User-friendly parse error messages

## Files

| File | Purpose |
|------|---------|
| `oid.ts` | OID generation, injection, and removal |
| `mapping.ts` | Maps OIDs to source code line/column locations |
| `transform.ts` | Applies style, insert, delete, and text actions |
| `errors.ts` | `ParserError`, `OIDError`, `TransformError` classes |
| `index.ts` | Barrel exports for clean imports |

## Usage

```typescript
import { 
    injectOids, 
    buildOidMapping, 
    transformCode,
    ParserError,
    formatError
} from '@/lib/parser';

// 1. Inject OIDs into code
const codeWithOids = injectOids(sourceCode, 'src/app/page.tsx');

// 2. Build mapping for lookups
const mapping = buildOidMapping(codeWithOids, 'src/app/page.tsx');

// 3. Transform based on user action
const updatedCode = transformCode(codeWithOids, {
    type: 'style',
    targetOid: 'abc123',
    after: { className: 'new-class bg-blue-500' }
});

// 4. Handle errors gracefully
try {
    const result = injectOids(invalidCode, filePath);
} catch (error) {
    if (error instanceof ParserError) {
        console.error(`Line ${error.lineNumber}: ${error.message}`);
    }
}
```

## OID Format

OIDs are **7-character alphanumeric hashes** derived from:
- File path (for uniqueness across files)
- Line number (1-indexed)
- Element index (for siblings on same line)

Example: `a3f72b1`, `0x7d2c9`

The same inputs always produce the same OID, enabling stable element identification across edits.

## Transformation Types

| Type | Description |
|------|-------------|
| `style` | Modify className or inline styles |
| `insert` | Add new JSX element |
| `delete` | Remove element from tree |
| `text` | Update text content |
| `move` | Reorder element position |

## Error Classes

```typescript
// Syntax errors with location
throw new ParserError('Unexpected token', 15, 24, 'page.tsx');

// OID-specific errors
throw new OIDError('Element not found', 'abc123');

// Transformation failures
throw new TransformError('Cannot delete root', 'delete', 'abc123');
```

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Source Code                          │
└────────────────────────┬────────────────────────────────┘
                         │ parser.parse()
                         ▼
┌─────────────────────────────────────────────────────────┐
│                    Babel AST                            │
└────────────────────────┬────────────────────────────────┘
                         │ traverse()
          ┌──────────────┼──────────────┐
          ▼              ▼              ▼
    ┌──────────┐  ┌──────────┐  ┌──────────┐
    │ Inject   │  │ Build    │  │Transform │
    │ OIDs     │  │ Mapping  │  │ Code     │
    └──────────┘  └──────────┘  └──────────┘
          │              │              │
          └──────────────┼──────────────┘
                         │ generate()
                         ▼
┌─────────────────────────────────────────────────────────┐
│                   Modified Code                         │
└─────────────────────────────────────────────────────────┘
```

## Performance

- **Error Recovery**: Babel `errorRecovery: true` for partial parsing
- **Line Retention**: `retainLines: true` preserves formatting
- **Quick Checks**: `hasOids()` avoids full parse when possible
