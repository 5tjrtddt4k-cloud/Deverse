/**
 * @deverse/pathfinder-core
 *
 * Pure JSX transform — no framework deps, works with any bundler pipeline.
 *
 * transformJSX() parses source code, walks every JSXOpeningElement, and
 * injects data-dev-id="relativePath:line:col" using magic-string so the
 * original source map is preserved. Source files on disk are NEVER touched.
 */

import * as path from 'path';
import { parse } from '@babel/parser';
import _traverse from '@babel/traverse';
import MagicString from 'magic-string';

// Handle both ESM default export and CommonJS default interop
const traverse = (_traverse as any).default ?? _traverse;

// ────────────────────────────────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────────────────────────────────

export interface TransformOptions {
    /** Absolute path to the file being transformed */
    filePath: string;
    /** Project root for computing relative paths */
    root: string;
    /** Attribute name to inject (default: 'data-dev-id') */
    attribute?: string;
    /** Second attribute for component name (default: 'data-component-name') */
    componentAttribute?: string;
}

export interface TransformResult {
    code: string;
    map: ReturnType<MagicString['generateMap']>;
}

// ────────────────────────────────────────────────────────────────────────────
// Main transform
// ────────────────────────────────────────────────────────────────────────────

/**
 * Transform JSX source code by injecting build-time source location attributes.
 *
 * Input:  `<div className="hero">`
 * Output: `<div data-dev-id="src/app/page.tsx:42:8" data-component-name="div" className="hero">`
 *
 * The original file on disk is NEVER modified. Attributes are injected in
 * memory via magic-string, which preserves the source map correctly.
 */
export function transformJSX(source: string, options: TransformOptions): TransformResult {
    const {
        filePath,
        root,
        attribute = 'data-dev-id',
        componentAttribute = 'data-component-name',
    } = options;

    const relativePath = path.relative(root, filePath).replace(/\\/g, '/');

    let ast: ReturnType<typeof parse>;
    try {
        ast = parse(source, {
            sourceType: 'module',
            plugins: ['jsx', 'typescript', 'decorators-legacy'],
            sourceFilename: relativePath,
        });
    } catch {
        // If parsing fails (e.g. non-JSX file slipping through), return source unchanged
        const s = new MagicString(source);
        return { code: source, map: s.generateMap({ hires: true, source: relativePath }) };
    }

    const s = new MagicString(source);

    traverse(ast, {
        JSXOpeningElement(elementPath: any) {
            const node = elementPath.node;
            if (!node.loc) return;

            const { line, column: col } = node.loc.start;

            // Skip <> and <React.Fragment>
            if (
                (node.name.type === 'JSXIdentifier' && node.name.name === '') ||
                (node.name.type === 'JSXMemberExpression' &&
                    node.name.property.name === 'Fragment')
            ) {
                return;
            }

            // Skip if data-dev-id already present (backwards compat with old OID source files)
            const hasExisting = node.attributes.some(
                (attr: any) =>
                    attr.type === 'JSXAttribute' &&
                    attr.name?.type === 'JSXIdentifier' &&
                    attr.name.name === attribute
            );
            if (hasExisting) return;

            // Build metadata string: "path/file.tsx:line:col"
            const metadata = col > 0
                ? `${relativePath}:${line}:${col}`
                : `${relativePath}:${line}`;

            // Resolve element/component name
            const elementName = getElementName(node.name);

            // Inject attributes right after the tag name using magic-string
            // (source-map-safe — does not reformat surrounding code)
            const insertPos: number = node.name.end;
            s.appendLeft(
                insertPos,
                ` ${attribute}="${metadata}" ${componentAttribute}="${elementName}"`
            );
        },
    });

    return {
        code: s.toString(),
        map: s.generateMap({ hires: true, source: relativePath }),
    };
}

// ────────────────────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────────────────────

function getElementName(nameNode: any): string {
    if (nameNode.type === 'JSXIdentifier') {
        return nameNode.name;
    }
    if (nameNode.type === 'JSXMemberExpression') {
        const obj = nameNode.object.type === 'JSXIdentifier'
            ? nameNode.object.name
            : getElementName(nameNode.object);
        return `${obj}.${nameNode.property.name}`;
    }
    if (nameNode.type === 'JSXNamespacedName') {
        return `${nameNode.namespace.name}:${nameNode.name.name}`;
    }
    return 'unknown';
}

// Re-export metadata utilities
export { parseMetadata, serializeMetadata, isPathfinderMetadata } from './metadata';
export type { SourceLocation } from './metadata';
