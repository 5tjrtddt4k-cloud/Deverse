/**
 * Metadata utilities for Pathfinder's "filePath:line:col" format.
 *
 * The metadata string IS the source location — no hash, no mapping table.
 * Format: "src/app/page.tsx:42:8"  (col omitted when 0)
 */

export interface SourceLocation {
    filePath: string;
    line: number;
    col: number;
}

/**
 * Parse a Pathfinder metadata string into its components.
 *
 * Handles both formats:
 *   "src/app/page.tsx:42:8"   → { filePath: "src/app/page.tsx", line: 42, col: 8 }
 *   "src/app/page.tsx:42"     → { filePath: "src/app/page.tsx", line: 42, col: 0 }
 *
 * Old-style OID hashes ("a3f72b1") return null — caller should fall back to
 * the legacy hasMatchingOid() path.
 */
export function parseMetadata(value: string): SourceLocation | null {
    if (!value) return null;

    // New-style: contains "/" (file path) and ":" separators
    // Minimum valid form is "x:1" but a real path always has at least one "/"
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
            // "src/app/page.tsx:42" where colNum is actually the line
            filePath = rest;
            line = colNum;
            col = 0;
        }
    } else {
        // "src/app/page.tsx:42" format
        filePath = rest;
        line = colNum;
        col = 0;
    }

    // Must look like a file path (contains a slash) to be new-style
    if (!filePath.includes('/')) return null;

    return { filePath, line, col };
}

/**
 * Serialize a source location into the Pathfinder metadata string.
 */
export function serializeMetadata(loc: SourceLocation): string {
    if (loc.col > 0) {
        return `${loc.filePath}:${loc.line}:${loc.col}`;
    }
    return `${loc.filePath}:${loc.line}`;
}

/**
 * Returns true if the value looks like a new-style Pathfinder metadata string
 * (contains a "/" — file paths always do). Old-style OID hashes never contain "/".
 */
export function isPathfinderMetadata(value: string): boolean {
    return value.includes('/') && value.includes(':');
}
