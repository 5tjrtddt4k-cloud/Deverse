/**
 * OID Mapping Module
 * 
 * Builds a map from OIDs to their source code locations, enabling the editor
 * to know which file and line to modify when a user edits an element.
 * 
 * @module src/lib/parser/mapping
 */

import * as parser from '@babel/parser';
import traverse from '@babel/traverse';
import * as t from '@babel/types';
import { OID_ATTRIBUTE } from '@/lib/constants';

/**
 * Represents the source location of an element identified by its OID.
 * Used to map visual elements back to their code locations.
 */
export interface OidMapping {
    /** The data-dev-id attribute value */
    oid: string;
    /** Path to the source file */
    filePath: string;
    /** Start line number (1-indexed) */
    lineStart: number;
    /** End line number (1-indexed) */
    lineEnd: number;
    /** Start column number (0-indexed) */
    columnStart: number;
    /** End column number (0-indexed) */
    columnEnd: number;
    /** HTML tag name or component name */
    tagName: string;
    /** Name of the React component containing this element */
    componentName?: string;
    /** OID of the parent JSX element (for tree navigation) */
    parentOid?: string;
}

/**
 * Parse code and build a map of OID → source location.
 * Tracks component boundaries and parent-child relationships.
 * 
 * @param code - Source code with OIDs already injected
 * @param filePath - File path for the mappings
 * @returns Map of OID to OidMapping with complete location info
 * 
 * @example
 * const mapping = buildOidMapping(codeWithOids, 'src/app/page.tsx');
 * const info = mapping.get('a3f72b1');
 * // { oid: 'a3f72b1', filePath: 'src/app/page.tsx', lineStart: 5, ... }
 */
export function buildOidMapping(code: string, filePath: string): Map<string, OidMapping> {
    const mapping = new Map<string, OidMapping>();

    const ast = parser.parse(code, {
        sourceType: 'module',
        plugins: ['jsx', 'typescript'],
    });

    // Stack to track parent OIDs for nested elements
    const oidStack: string[] = [];
    // Track the current React component name
    let currentComponent: string | undefined;

    traverse(ast, {
        // Track function component declarations (function Component() { ... })
        FunctionDeclaration(path: { node: t.FunctionDeclaration }) {
            if (path.node.id && /^[A-Z]/.test(path.node.id.name)) {
                currentComponent = path.node.id.name;
            }
        },

        // Track arrow function components (const Component = () => { ... })
        VariableDeclarator(path: { node: t.VariableDeclarator }) {
            if (t.isIdentifier(path.node.id) && /^[A-Z]/.test(path.node.id.name)) {
                currentComponent = path.node.id.name;
            }
        },

        // Process JSX elements with enter/exit to maintain the stack
        JSXElement: {
            enter(path: { node: t.JSXElement }) {
                const openingElement = path.node.openingElement;

                // Find the data-dev-id attribute
                const oidAttr = openingElement.attributes.find(
                    (attr): attr is t.JSXAttribute =>
                        t.isJSXAttribute(attr) &&
                        t.isJSXIdentifier(attr.name) &&
                        attr.name.name === OID_ATTRIBUTE &&
                        t.isStringLiteral(attr.value)
                );

                if (oidAttr && t.isStringLiteral(oidAttr.value)) {
                    const oid = oidAttr.value.value;
                    const loc = path.node.loc;

                    // Extract tag name (handles both simple tags and member expressions)
                    const tagName = getTagName(openingElement.name);

                    mapping.set(oid, {
                        oid,
                        filePath,
                        lineStart: loc?.start.line ?? 0,
                        lineEnd: loc?.end.line ?? 0,
                        columnStart: loc?.start.column ?? 0,
                        columnEnd: loc?.end.column ?? 0,
                        tagName,
                        componentName: currentComponent,
                        parentOid: oidStack.length > 0 ? oidStack[oidStack.length - 1] : undefined,
                    });

                    // Push this OID onto the stack for child elements
                    oidStack.push(oid);
                }
            },

            exit(path: { node: t.JSXElement }) {
                const openingElement = path.node.openingElement;

                // Pop from stack when leaving an element with OID
                const hasOid = openingElement.attributes.some(
                    (attr): attr is t.JSXAttribute =>
                        t.isJSXAttribute(attr) &&
                        t.isJSXIdentifier(attr.name) &&
                        attr.name.name === OID_ATTRIBUTE
                );

                if (hasOid) {
                    oidStack.pop();
                }
            },
        },
    });

    return mapping;
}

/**
 * Extract tag name from JSX element name node.
 * Handles simple identifiers (div), member expressions (Foo.Bar), and namespaced names.
 */
function getTagName(name: t.JSXIdentifier | t.JSXMemberExpression | t.JSXNamespacedName): string {
    if (t.isJSXIdentifier(name)) {
        return name.name;
    }
    if (t.isJSXMemberExpression(name)) {
        const objectName = t.isJSXIdentifier(name.object)
            ? name.object.name
            : getTagName(name.object);
        return `${objectName}.${name.property.name}`;
    }
    if (t.isJSXNamespacedName(name)) {
        return `${name.namespace.name}:${name.name.name}`;
    }
    return 'unknown';
}

/**
 * Find the OID of an element at a specific line number.
 * Useful for code → visual selection (clicking in Monaco → selecting in canvas).
 * 
 * @param mapping - The OID mapping to search
 * @param line - Line number to find (1-indexed)
 * @returns The OID at that line, or null if not found
 * 
 * @example
 * const oid = findOidAtLine(mapping, 15);
 * if (oid) elementsManager.select(oid);
 */
export function findOidAtLine(mapping: Map<string, OidMapping>, line: number): string | null {
    // Find the most specific (smallest range) element containing this line
    let bestMatch: OidMapping | null = null;

    for (const info of mapping.values()) {
        if (line >= info.lineStart && line <= info.lineEnd) {
            // Prefer smaller ranges (more specific elements)
            if (!bestMatch || (info.lineEnd - info.lineStart) < (bestMatch.lineEnd - bestMatch.lineStart)) {
                bestMatch = info;
            }
        }
    }

    return bestMatch?.oid ?? null;
}

/**
 * Get all child OIDs for a given parent OID.
 * 
 * @param mapping - The OID mapping to search
 * @param parentOid - The parent OID to find children for
 * @returns Array of child OIDs
 */
export function getChildOids(mapping: Map<string, OidMapping>, parentOid: string): string[] {
    const children: string[] = [];

    for (const info of mapping.values()) {
        if (info.parentOid === parentOid) {
            children.push(info.oid);
        }
    }

    return children;
}

/**
 * Get the ancestor chain for an OID (parent, grandparent, etc).
 * 
 * @param mapping - The OID mapping to search
 * @param oid - The OID to find ancestors for
 * @returns Array of ancestor OIDs from immediate parent to root
 */
export function getAncestorOids(mapping: Map<string, OidMapping>, oid: string): string[] {
    const ancestors: string[] = [];
    let current = mapping.get(oid);

    while (current?.parentOid) {
        ancestors.push(current.parentOid);
        current = mapping.get(current.parentOid);
    }

    return ancestors;
}
