/**
 * Re-export Pathfinder metadata utilities for use within the editor src/ tree.
 *
 * These functions are the editor-side complement to @deverse/pathfinder-core —
 * they parse the "filePath:line:col" strings that the loader injects at build time.
 */

/**
 * Parsed representation of a Pathfinder metadata string.
 */
export interface SourceLocation {
    filePath: string;
    line: number;
    col: number;
}

/**
 * Parse a Pathfinder metadata string into its components.
 *
 * New-style (contains "/"): "src/app/page.tsx:42:8" → { filePath, line: 42, col: 8 }
 * Old-style OID hash:       "a3f72b1"               → null (caller uses OID fallback)
 */
export function parseMetadata(value: string): SourceLocation | null {
    if (!value) return null;

    const lastColon = value.lastIndexOf(':');
    if (lastColon === -1) return null;

    const maybeCol = value.slice(lastColon + 1);
    const colNum = parseInt(maybeCol, 10);
    if (isNaN(colNum)) return null;

    const rest = value.slice(0, lastColon);
    const secondLastColon = rest.lastIndexOf(':');

    let filePath: string;
    let line: number;
    let col: number;

    if (secondLastColon !== -1) {
        const maybeLine = rest.slice(secondLastColon + 1);
        const lineNum = parseInt(maybeLine, 10);

        if (!isNaN(lineNum) && rest.slice(0, secondLastColon).includes('/')) {
            // "src/app/page.tsx:42:8"
            filePath = rest.slice(0, secondLastColon);
            line = lineNum;
            col = colNum;
        } else {
            // treat colNum as the line number
            filePath = rest;
            line = colNum;
            col = 0;
        }
    } else {
        filePath = rest;
        line = colNum;
        col = 0;
    }

    // Must have a slash to be a file path (not an OID hash)
    if (!filePath.includes('/')) return null;

    return { filePath, line, col };
}

/**
 * Returns true if value looks like a new-style Pathfinder metadata string.
 * Old-style OID hashes never contain "/" or ":".
 */
export function isPathfinderMetadata(value: string): boolean {
    return value.includes('/') && value.includes(':');
}

/**
 * Serialize a source location into a Pathfinder metadata string.
 */
export function serializeMetadata(loc: SourceLocation): string {
    if (loc.col > 0) {
        return `${loc.filePath}:${loc.line}:${loc.col}`;
    }
    return `${loc.filePath}:${loc.line}`;
}
