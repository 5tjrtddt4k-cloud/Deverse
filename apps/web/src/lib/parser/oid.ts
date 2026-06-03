/**
 * OID (Object ID) Generator Module
 * 
 * Generates unique identifiers for JSX elements and injects them as
 * data-dev-id attributes to map DOM elements to their source code locations.
 * 
 * @module src/lib/parser/oid
 */

import * as recast from 'recast';
import traverse from '@babel/traverse';
import * as t from '@babel/types';
import { OID_ATTRIBUTE } from '@/lib/constants';
import { ParserError } from './errors';

// Babel-TypeScript parser for recast
import * as babelTsParser from 'recast/parsers/babel-ts';

// Re-export for backward compatibility with existing imports
export { OID_ATTRIBUTE };

/**
 * Generate a deterministic 7-character OID from file path, line, and element index.
 * Uses a simple hash function that's browser-compatible (no crypto required).
 * 
 * @param filePath - Path to the source file
 * @param line - Line number in the source file (1-indexed)
 * @param index - Element index within the file (0-indexed)
 * @returns A 7-character (or less) alphanumeric hash
 * 
 * @example
 * generateOid('src/app/page.tsx', 10, 0) // Returns something like "a3f72b1"
 */
export function generateOid(filePath: string, line: number, index: number): string {
    const input = `${filePath}:${line}:${index}`;

    // Simple hash function (djb2 variant) - browser-compatible, no crypto needed
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
        const char = input.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash; // Convert to 32-bit integer
    }

    // Convert to base36 and take first 7 characters
    return Math.abs(hash).toString(36).substring(0, 7).padStart(7, '0');
}

/**
 * Inject data-dev-id attributes into all JSX elements that don't have one.
 * Parses the code with Babel, traverses the AST, adds attributes, and regenerates.
 * 
 * @param code - Source code containing JSX/TSX
 * @param filePath - File path used for OID generation
 * @returns Modified code with data-dev-id attributes on all JSX elements
 * @throws {ParserError} If code cannot be parsed
 * 
 * @example
 * const code = `<div className="container"><h1>Hello</h1></div>`;
 * const result = injectOids(code, 'src/app/page.tsx');
 * // Result: `<div data-dev-id="a3f72b1" className="container"><h1 data-dev-id="b2c81d3">Hello</h1></div>`
 */
/**
 * Inject data-dev-id attributes into all JSX elements that don't have one.
 * Parses the code with Babel, traverses the AST, adds attributes, and regenerates.
 * 
 * @param code - Source code containing JSX/TSX
 * @param filePath - File path used for OID generation
 * @returns Object containing modified code and boolean indicating if changes were made
 * @throws {ParserError} If code cannot be parsed
 */
export function injectOids(code: string, filePath: string): { code: string; modified: boolean } {
    try {
        const ast = recast.parse(code, {
            parser: babelTsParser,
            sourceFileName: filePath // Helps recast with source mapping if needed
        });

        if (ast.errors && ast.errors.length > 0) {
            const firstError = ast.errors[0];
            throw new ParserError(
                `Syntax error: ${firstError.reasonCode || 'Invalid syntax'}`,
                firstError.loc?.line,
                firstError.loc?.column,
                filePath
            );
        }

        let modified = false;
        const existingOids = new Set<string>();
        const nodesToInject: t.JSXOpeningElement[] = [];

        // Pass 1: Collect existing OIDs and identify nodes needing injection
        traverse(ast, {
            JSXOpeningElement(path: { node: t.JSXOpeningElement }) {
                const oidAttr = path.node.attributes.find(
                    (attr): attr is t.JSXAttribute =>
                        t.isJSXAttribute(attr) &&
                        t.isJSXIdentifier(attr.name) &&
                        attr.name.name === OID_ATTRIBUTE
                );

                if (oidAttr && t.isStringLiteral(oidAttr.value)) {
                    existingOids.add(oidAttr.value.value);
                } else {
                    nodesToInject.push(path.node);
                }
            },
        });

        // Pass 2: Inject OIDs into missing nodes
        let elementIndex = 0;
        for (const node of nodesToInject) {
            const line = node.loc?.start.line || 0;
            let oid = generateOid(filePath, line, elementIndex++);

            // Ensure uniqueness
            let collisionCount = 0;
            while (existingOids.has(oid)) {
                oid = generateOid(filePath, line, elementIndex + (collisionCount++ * 1000));
            }

            existingOids.add(oid);

            // Add attribute
            node.attributes.unshift(
                t.jsxAttribute(
                    t.jsxIdentifier(OID_ATTRIBUTE),
                    t.stringLiteral(oid)
                )
            );
            modified = true;
        }

        if (!modified) {
            return { code, modified: false };
        }

        return {
            code: recast.print(ast).code,
            modified: true
        };
    } catch (error) {
        if (error instanceof ParserError) {
            throw error;
        }
        throw ParserError.fromBabelError(error, filePath);
    }
}

/**
 * Check if code already contains OID attributes.
 * Quick string check before running full AST parsing.
 * 
 * @param code - Source code to check
 * @returns true if code contains data-dev-id attributes
 */
export function hasOids(code: string): boolean {
    return code.includes(`${OID_ATTRIBUTE}=`);
}

/**
 * Remove all OID attributes from code.
 * Useful for exporting clean code without editor-specific attributes.
 * 
 * @param code - Source code containing JSX/TSX with OIDs
 * @returns Clean code with all data-dev-id attributes removed
 */
export function removeOids(code: string): string {
    // Quick check - if no OIDs, return as-is
    if (!hasOids(code)) {
        return code;
    }

    const ast = recast.parse(code, { parser: babelTsParser });

    traverse(ast, {
        JSXOpeningElement(path: { node: t.JSXOpeningElement }) {
            path.node.attributes = path.node.attributes.filter(
                (attr: t.JSXAttribute | t.JSXSpreadAttribute) => !(t.isJSXAttribute(attr) &&
                    t.isJSXIdentifier(attr.name) &&
                    attr.name.name === OID_ATTRIBUTE)
            );
        },
    });

    return recast.print(ast).code;
}

/**
 * Extract the OID from a JSX element's attributes.
 * Useful for reading existing OIDs from code.
 * 
 * @param code - Source code snippet containing a single JSX element
 * @returns The OID value if found, null otherwise
 */
export function extractOid(code: string): string | null {
    const match = code.match(new RegExp(`${OID_ATTRIBUTE}="([^"]+)"`));
    return match ? match[1] : null;
}
