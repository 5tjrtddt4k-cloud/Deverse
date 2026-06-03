/**
 * Code Transformation Module
 * 
 * Transforms source code AST based on visual edit actions (style changes,
 * text changes, move operations, etc.). This module handles the code side of visual editing.
 * 
 * Uses recast for parsing and printing to preserve original formatting.
 * 
 * @module src/lib/parser/transform
 */

import * as recast from 'recast';
import traverse from '@babel/traverse';
import * as t from '@babel/types';
import { OID_ATTRIBUTE } from '@/lib/constants';
import { isPathfinderMetadata, parseMetadata } from '@/lib/parser/metadata';
import type { Action, StyleAction, TextAction, MoveAction, InsertAction, DeleteAction } from '@/types/actions';

// Babel-TypeScript parser for recast
import * as babelTsParser from 'recast/parsers/babel-ts';

// ============================================================================
// Main Transform Function
// ============================================================================

/**
 * Transform code based on an action.
 * Parses the code, applies the transformation, and regenerates with preserved formatting.
 * 
 * @param code - Current source code
 * @param action - Action describing the transformation
 * @returns Modified source code, or null if transform was blocked/failed
 * 
 * @example
 * const newCode = transformCode(code, {
 *   type: 'style',
 *   targetOid: 'abc123',
 *   after: { className: 'bg-blue-500 p-4' }
 * });
 * if (newCode === null) {
 *   console.log('Transform was blocked');
 * }
 */
export function transformCode(code: string, action: Action): string | null {
    // Parse with recast (uses Babel parser internally, preserves formatting)
    const ast = recast.parse(code, { parser: babelTsParser });

    let success = true;

    switch (action.type) {
        case 'style':
            success = applyStyleTransform(ast, action as StyleAction);
            break;
        case 'text':
            success = applyTextTransform(ast, action as TextAction);
            break;
        case 'move':
            success = applyMoveTransform(ast, action as MoveAction);
            break;
        case 'insert':
            success = applyInsertTransform(ast, action as InsertAction);
            break;
        case 'delete':
            success = applyDeleteTransform(ast, action as DeleteAction);
            break;
        case 'attribute':
            // These will be implemented in future tasks
            console.warn(`Transform type '${action.type}' not yet implemented`);
            success = false;
            break;
        default:
            console.warn(`Unknown action type: ${(action as Action).type}`);
            success = false;
    }

    if (!success) {
        return null; // Signal that transform was blocked
    }

    // Print with recast - preserves original formatting for unchanged code
    return recast.print(ast).code;
}

// ============================================================================
// Style Transformation
// ============================================================================

/**
 * Apply style transformation - update className and/or style attribute.
 * @returns true if transform was applied, false if target not found
 */
function applyStyleTransform(ast: t.File, action: StyleAction): boolean {
    const { targetOid, after } = action;
    let found = false;

    traverse(ast, {
        JSXOpeningElement(path: { node: t.JSXOpeningElement }) {
            // Find element with matching OID
            if (!matchesTarget(path.node, targetOid)) return;
            found = true;

            // Update className if provided
            if (after.className !== undefined) {
                updateOrAddAttribute(path.node, 'className', t.stringLiteral(after.className));
            }

            // Update inline style if provided (merge)
            if (after.inlineStyles) {
                const node = path.node;
                const existingAttr = node.attributes.find(
                    (attr): attr is t.JSXAttribute =>
                        t.isJSXAttribute(attr) &&
                        t.isJSXIdentifier(attr.name) &&
                        attr.name.name === 'style'
                );

                const currentStyles: Record<string, string> = {};

                // Parse existing styles
                if (existingAttr && t.isJSXExpressionContainer(existingAttr.value) && t.isObjectExpression(existingAttr.value.expression)) {
                    existingAttr.value.expression.properties.forEach(prop => {
                        if (t.isObjectProperty(prop)) {
                            const key = t.isIdentifier(prop.key) ? prop.key.name : t.isStringLiteral(prop.key) ? prop.key.value : null;
                            const val = t.isStringLiteral(prop.value) ? prop.value.value : null;
                            if (key && val !== null) {
                                currentStyles[key] = val;
                            }
                        }
                    });
                }

                // Merge delta
                Object.entries(after.inlineStyles).forEach(([key, val]) => {
                    if (val === '' || val === null) {
                        delete currentStyles[key];
                    } else {
                        currentStyles[key] = val;
                    }
                });

                // Write back
                if (Object.keys(currentStyles).length === 0) {
                    // Remove style attribute if empty
                    if (existingAttr) {
                        node.attributes = node.attributes.filter(attr => attr !== existingAttr);
                    }
                } else {
                    const styleObject = createStyleObject(currentStyles);
                    updateOrAddAttribute(node, 'style', t.jsxExpressionContainer(styleObject));
                }
            }
        },
    });

    return found;
}

// ============================================================================
// Text Transformation
// ============================================================================

/**
 * Apply text transformation - update text content of an element.
 * @returns true if transform was applied, false if blocked or target not found
 */
function applyTextTransform(ast: t.File, action: TextAction): boolean {
    const { targetOid, after } = action;
    let success = false;

    traverse(ast, {
        JSXElement(path: { node: t.JSXElement }) {
            if (!matchesTarget(path.node.openingElement, targetOid)) return;

            // SAFETY CHECK: Do not allow text editing if the element contains other JSX elements.
            // This prevents the "Delete Everything" bug where editing a container wipes its children.
            const hasComplexChildren = path.node.children.some(
                child =>
                    t.isJSXElement(child) ||
                    t.isJSXFragment(child) ||
                    t.isJSXExpressionContainer(child) || // e.g. {variable}
                    t.isJSXSpreadChild(child)            // e.g. {...props}
            );

            if (hasComplexChildren) {
                console.warn(`[Transform] BLOCKED: Text edit on container element: ${targetOid}`);
                success = false;
                return;
            }

            // Prepare new children
            const newChildren: (t.JSXText | t.JSXElement | t.JSXExpressionContainer | t.JSXSpreadChild | t.JSXFragment)[] = [];
            const lines = after.text.split('\n');

            lines.forEach((line, index) => {
                if (index > 0) {
                    // Add <br /> for newlines
                    newChildren.push(
                        t.jsxElement(
                            t.jsxOpeningElement(t.jsxIdentifier('br'), [], true),
                            null,
                            [],
                            true
                        )
                    );
                }
                if (line) {
                    newChildren.push(t.jsxText(line));
                }
            });

            // We'll replace all children with the new text structure.
            path.node.children = newChildren;
            success = true;
        },
    });

    return success;
}

// ============================================================================
// Move Transformation
// ============================================================================

/**
 * Apply move transformation - relocate element to new parent or reposition if absolute.
 * @returns true if transform was applied, false if blocked or parents not found
 */
function applyMoveTransform(ast: t.File, action: MoveAction): boolean {
    const { targetOid, before, after } = action;

    // Handle absolute positioning (set top/left instead of moving in tree)
    if (after.position) {
        let positionApplied = false;

        traverse(ast, {
            JSXElement(path: { node: t.JSXElement, skip: () => void }) {
                if (positionApplied) return;

                if (matchesTarget(path.node.openingElement, targetOid)) {
                    // Find or create style attribute
                    const attrs = path.node.openingElement.attributes;
                    let styleAttr = attrs.find(
                        (attr): attr is t.JSXAttribute =>
                            t.isJSXAttribute(attr) &&
                            t.isJSXIdentifier(attr.name) &&
                            attr.name.name === 'style'
                    );

                    // Build new inline styles object
                    const newStyles: Record<string, string> = {};

                    // Extract existing styles if present
                    if (styleAttr && t.isJSXExpressionContainer(styleAttr.value)) {
                        const expr = styleAttr.value.expression;
                        if (t.isObjectExpression(expr)) {
                            for (const prop of expr.properties) {
                                if (t.isObjectProperty(prop) && t.isIdentifier(prop.key)) {
                                    if (t.isStringLiteral(prop.value)) {
                                        newStyles[prop.key.name] = prop.value.value;
                                    } else if (t.isNumericLiteral(prop.value)) {
                                        newStyles[prop.key.name] = String(prop.value.value);
                                    }
                                }
                            }
                        }
                    }

                    // Set top/left from action
                    newStyles['top'] = after.position!.top;
                    newStyles['left'] = after.position!.left;

                    // Build new style object expression
                    const styleProperties = Object.entries(newStyles).map(([key, value]) =>
                        t.objectProperty(t.identifier(key), t.stringLiteral(value))
                    );
                    const styleObject = t.objectExpression(styleProperties);
                    const newStyleAttr = t.jsxAttribute(
                        t.jsxIdentifier('style'),
                        t.jsxExpressionContainer(styleObject)
                    );

                    // Remove old style if exists, add new
                    path.node.openingElement.attributes = attrs.filter(
                        attr => !(t.isJSXAttribute(attr) && t.isJSXIdentifier(attr.name) && attr.name.name === 'style')
                    );
                    path.node.openingElement.attributes.push(newStyleAttr);

                    positionApplied = true;
                    path.skip();
                }
            },
        });

        if (!positionApplied) {
            console.warn('[Transform] BLOCKED: Target element not found for position update:', targetOid);
            return false;
        }

        console.log('[Transform] Applied absolute position:', after.position);
        return true;
    }

    // Standard index-based move (existing logic)
    // Skip if position unchanged
    if (before.parentOid === after.parentOid && before.index === after.index) {
        return true; // No change needed, but not an error
    }

    let targetElement: t.JSXElement | null = null;
    let targetPath: any = null;

    // First pass: find and store the target element
    traverse(ast, {
        JSXElement(path: { node: t.JSXElement, parentPath: any, skip: () => void }) {
            // If already found, skip traversal logic
            if (targetElement) return;

            if (matchesTarget(path.node.openingElement, targetOid)) {
                targetElement = t.cloneNode(path.node, true);
                targetPath = path;
            }
        },
    });

    if (!targetElement || !targetPath) {
        console.warn('[Transform] BLOCKED: Target element not found:', targetOid);
        return false;
    }

    // CRITICAL FIX: First verify the new parent exists BEFORE removing from old position.
    // This prevents data loss when move fails to find the target parent.
    let newParentExists = false;
    traverse(ast, {
        JSXElement(path: { node: t.JSXElement, skip: () => void }) {
            if (newParentExists) return;
            if (matchesTarget(path.node.openingElement, after.parentOid)) {
                newParentExists = true;
                path.skip();
            }
        },
    });

    if (!newParentExists) {
        console.warn('[Transform] BLOCKED: New parent not found, aborting move to prevent data loss:', after.parentOid);
        return false; // Abort entirely - don't remove the element!
    }

    // Remove from old parent - now safe because we verified new parent exists
    targetPath.remove();

    // Second pass: find new parent and insert
    let inserted = false;

    traverse(ast, {
        JSXElement(path: { node: t.JSXElement, skip: () => void }) {
            if (inserted) return;

            if (matchesTarget(path.node.openingElement, after.parentOid)) {

                // Insert at specified index
                const children = path.node.children;

                // Calculate insertion index
                let insertIndex = 0;
                let jsxCount = 0;

                for (let i = 0; i < children.length; i++) {
                    const child = children[i];
                    if (t.isJSXElement(child) || t.isJSXFragment(child)) {
                        if (jsxCount === after.index) {
                            insertIndex = i;
                            break;
                        }
                        jsxCount++;
                    }
                    insertIndex = i + 1;
                }

                children.splice(insertIndex, 0, targetElement!);
                inserted = true;
                path.skip();
            }
        },
    });

    if (!inserted) {
        console.error('[Transform] Unexpected: Parent verified but insertion failed:', after.parentOid);
        return false;
    }

    return true;
}


// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Check if a JSX opening element has a matching OID attribute.
 * Legacy path — used as fallback for old-style hash OIDs ("a3f72b1").
 */
function hasMatchingOid(node: t.JSXOpeningElement, targetOid: string): boolean {
    return node.attributes.some(
        (attr): attr is t.JSXAttribute =>
            t.isJSXAttribute(attr) &&
            t.isJSXIdentifier(attr.name) &&
            attr.name.name === OID_ATTRIBUTE &&
            t.isStringLiteral(attr.value) &&
            attr.value.value === targetOid
    );
}

/**
 * Check if a JSX opening element starts at the given source position.
 * New-style Pathfinder path — line/col come from the metadata string.
 */
function isAtPosition(node: t.JSXOpeningElement, line: number, col: number): boolean {
    if (!node.loc) return false;
    return node.loc.start.line === line && node.loc.start.column === col;
}

/**
 * Dual-mode element finder — the core of the backwards-compatible transition.
 *
 * For new-style Pathfinder OIDs ("src/app/page.tsx:42:8"):
 *   → parse the line:col, find element by position in the AST
 *
 * For old-style hash OIDs ("a3f72b1"):
 *   → fall back to searching for the data-dev-id attribute in the source
 *
 * This lets existing projects (which have OIDs written into their .tsx files)
 * continue to work without any migration step.
 */
function matchesTarget(node: t.JSXOpeningElement, targetOid: string): boolean {
    if (isPathfinderMetadata(targetOid)) {
        const loc = parseMetadata(targetOid);
        if (loc) {
            return isAtPosition(node, loc.line, loc.col);
        }
    }
    // Fall back to legacy OID attribute search
    return hasMatchingOid(node, targetOid);
}

/**
 * Update an existing attribute or add a new one.
 */
function updateOrAddAttribute(
    node: t.JSXOpeningElement,
    name: string,
    value: t.JSXAttribute['value']
): void {
    const existingAttr = node.attributes.find(
        (attr): attr is t.JSXAttribute =>
            t.isJSXAttribute(attr) &&
            t.isJSXIdentifier(attr.name) &&
            attr.name.name === name
    );

    if (existingAttr) {
        existingAttr.value = value;
    } else {
        node.attributes.push(t.jsxAttribute(t.jsxIdentifier(name), value));
    }
}

/**
 * Create a style object expression from a styles record.
 */
function createStyleObject(styles: Record<string, string>): t.ObjectExpression {
    const properties = Object.entries(styles).map(([key, value]) =>
        t.objectProperty(
            // Use identifier for camelCase, string literal for kebab-case
            /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key)
                ? t.identifier(key)
                : t.stringLiteral(key),
            t.stringLiteral(value)
        )
    );
    return t.objectExpression(properties);
}

/**
 * Get the current className from an element by OID.
 * Useful for preserving existing classes when adding new ones.
 * 
 * @param code - Source code to search
 * @param targetOid - OID of the element
 * @returns Current className value or null if not found
 */
export function getClassName(code: string, targetOid: string): string | null {
    let className: string | null = null;

    const ast = recast.parse(code, { parser: babelTsParser });

    traverse(ast, {
        JSXOpeningElement(path: { node: t.JSXOpeningElement }) {
            if (!matchesTarget(path.node, targetOid)) return;

            const classNameAttr = path.node.attributes.find(
                (attr): attr is t.JSXAttribute =>
                    t.isJSXAttribute(attr) &&
                    t.isJSXIdentifier(attr.name) &&
                    attr.name.name === 'className'
            );

            if (classNameAttr && t.isStringLiteral(classNameAttr.value)) {
                className = classNameAttr.value.value;
            }
        },
    });

    return className;
}

/**
 * Get the current inline styles from an element by OID.
 * 
 * @param code - Source code to search
 * @param targetOid - OID of the element
 * @returns Current inline styles or null if not found
 */
export function getInlineStyles(code: string, targetOid: string): Record<string, string> | null {
    let styles: Record<string, string> | null = null;

    const ast = recast.parse(code, { parser: babelTsParser });

    traverse(ast, {
        JSXOpeningElement(path: { node: t.JSXOpeningElement }) {
            if (!matchesTarget(path.node, targetOid)) return;

            const styleAttr = path.node.attributes.find(
                (attr): attr is t.JSXAttribute =>
                    t.isJSXAttribute(attr) &&
                    t.isJSXIdentifier(attr.name) &&
                    attr.name.name === 'style'
            );

            if (
                styleAttr &&
                t.isJSXExpressionContainer(styleAttr.value) &&
                t.isObjectExpression(styleAttr.value.expression)
            ) {
                styles = {};
                for (const prop of styleAttr.value.expression.properties) {
                    if (t.isObjectProperty(prop)) {
                        const key = t.isIdentifier(prop.key)
                            ? prop.key.name
                            : t.isStringLiteral(prop.key)
                                ? prop.key.value
                                : null;
                        const value = t.isStringLiteral(prop.value) ? prop.value.value : null;
                        if (key && value) {
                            styles[key] = value;
                        }
                    }
                }
            }
        },
    });

    return styles;
}

/**
 * Get current parent OID and index for an element
 * Used to populate action.before state
 */
export function getElementPosition(code: string, targetOid: string): { parentOid: string; index: number } | null {
    const ast = recast.parse(code, { parser: babelTsParser });

    let result: { parentOid: string; index: number } | null = null;

    traverse(ast, {
        JSXElement(path: { node: t.JSXElement, parentPath: any }) {
            // Found target
            if (matchesTarget(path.node.openingElement, targetOid)) {

                // Look for parent
                const parentPath = path.parentPath;
                if (parentPath && parentPath.isJSXElement()) {
                    const parentNode = parentPath.node;

                    // Get parent OID — prefer new-style position metadata, fall back to attribute
                    let parentOid: string | undefined;

                    // New-style: read position from the AST node location directly.
                    // The parent's "OID" is its position string — same format the loader injects.
                    if (parentNode.openingElement.loc) {
                        const { line, column: col } = parentNode.openingElement.loc.start;
                        // We don't know the filePath inside this utility, so we use the attribute
                        // if present (new-style loader injected), else fall back to generating
                        // from line:col (will be resolved by ActionManager using its filePath).
                        const existingAttr = parentNode.openingElement.attributes.find(
                            (attr: t.JSXAttribute | t.JSXSpreadAttribute) => t.isJSXAttribute(attr) &&
                                t.isJSXIdentifier((attr as t.JSXAttribute).name) &&
                                (attr as t.JSXAttribute).name.type === 'JSXIdentifier' &&
                                ((attr as t.JSXAttribute).name as t.JSXIdentifier).name === OID_ATTRIBUTE &&
                                t.isStringLiteral((attr as t.JSXAttribute).value)
                        ) as t.JSXAttribute | undefined;

                        if (existingAttr && t.isStringLiteral(existingAttr.value)) {
                            parentOid = existingAttr.value.value;
                        } else {
                            // No attribute in source (clean file) — encode as "line:col" marker.
                            // ActionManager will prepend the filePath when constructing the full OID.
                            parentOid = `__pos:${line}:${col}`;
                        }
                    }

                    if (parentOid) {
                        // Calculate index among siblings
                        const siblings = parentNode.children;
                        let index = 0;
                        let found = false;

                        for (const child of siblings) {
                            if (child === path.node) {
                                found = true;
                                break;
                            }
                            if (t.isJSXElement(child) || t.isJSXFragment(child)) {
                                index++;
                            }
                        }

                        if (found) {
                            result = { parentOid, index };
                        }
                    }
                }
            }
        },
    });

    return result;
}

// ============================================================================
// Insert Transformation
// ============================================================================

/**
 * Apply insert transformation - add new element to parent
 * @returns true if inserted, false if parent not found
 */
function applyInsertTransform(ast: t.File, action: InsertAction): boolean {
    const { parentOid, insertIndex, after } = action;

    // Parse the JSX fragment
    const fragmentAst = recast.parse(`<>${after.jsx}</>`, { parser: babelTsParser });

    // Extract the JSX element from the fragment
    let newElement: t.JSXElement | null = null;
    traverse(fragmentAst, {
        JSXElement(path: any) {
            newElement = t.cloneNode(path.node, true);
            path.stop();
        },
    });

    if (!newElement) {
        console.warn('[Transform] Failed to parse insert JSX');
        return false;
    }

    // Remove invalid/temporary OID attributes if present in the source JSX
    // This prevents duplicate attributes (e.g., 'deverse-3' + real OID)
    (newElement as t.JSXElement).openingElement.attributes = (newElement as t.JSXElement).openingElement.attributes.filter(
        attr => !(
            t.isJSXAttribute(attr) &&
            t.isJSXIdentifier(attr.name) &&
            attr.name.name === OID_ATTRIBUTE
        )
    );

    // Add OID to the new element
    const oidAttr = t.jsxAttribute(
        t.jsxIdentifier(OID_ATTRIBUTE),
        t.stringLiteral(after.newOid)
    );
    (newElement as t.JSXElement).openingElement.attributes.push(oidAttr);

    // Find parent and insert
    let inserted = false;

    traverse(ast, {
        JSXElement(path: any) {
            if (inserted) return;

            const openingElement = path.node.openingElement;
            if (matchesTarget(openingElement, parentOid)) {
                const children = path.node.children;

                let actualIndex = 0;
                let jsxCount = 0;

                for (let i = 0; i < children.length; i++) {
                    const child = children[i];
                    if (t.isJSXElement(child) || t.isJSXFragment(child)) {
                        if (jsxCount === insertIndex) {
                            actualIndex = i;
                            break;
                        }
                        jsxCount++;
                    }
                    actualIndex = i + 1;
                }

                children.splice(actualIndex, 0, newElement!);
                inserted = true;
                path.skip();
            }
        },
    });

    if (!inserted) {
        console.warn('[Transform] Parent not found for insert:', parentOid);
    }

    return inserted;
}

// ============================================================================
// Delete Transformation
// ============================================================================

/**
 * Apply delete transformation - remove element from parent
 * @returns true if deleted/restored, false if target not found
 */
function applyDeleteTransform(ast: t.File, action: DeleteAction): boolean {

    // Check if this is a restore (Undo of delete)
    if (action.after) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { jsx, parentOid, index } = (action as any).after;

        const fragmentAst = recast.parse(`<>${jsx}</>`, { parser: babelTsParser });

        let newElement: t.JSXElement | null = null;
        traverse(fragmentAst, {
            JSXElement(path: any) {
                newElement = t.cloneNode(path.node, true);
                path.stop();
            },
        });

        if (!newElement) return false;

        let inserted = false;
        traverse(ast, {
            JSXElement(path: any) {
                if (inserted) return;

                if (matchesTarget(path.node.openingElement, parentOid)) {
                    const children = path.node.children;
                    let actualIndex = 0;
                    let jsxCount = 0;

                    for (let i = 0; i < children.length; i++) {
                        const child = children[i];
                        if (t.isJSXElement(child) || t.isJSXFragment(child)) {
                            if (jsxCount === index) {
                                actualIndex = i;
                                break;
                            }
                            jsxCount++;
                        }
                        actualIndex = i + 1;
                    }

                    children.splice(actualIndex, 0, newElement!);
                    inserted = true;
                    path.skip();
                }
            },
        });

        return inserted;
    }

    // Normal delete
    const { targetOid } = action;
    let deleted = false;

    traverse(ast, {
        JSXElement(path: any) {
            const openingElement = path.node.openingElement;
            if (matchesTarget(openingElement, targetOid)) {
                path.remove();
                deleted = true;
                path.stop();
            }
        },
    });

    return deleted;
}

/**
 * Get element's JSX string (for delete action before state)
 */
export function getElementJsx(code: string, targetOid: string): string | null {
    const ast = recast.parse(code, { parser: babelTsParser });

    let result: string | null = null;

    traverse(ast, {
        JSXElement(path: any) {
            const openingElement = path.node.openingElement;
            if (matchesTarget(openingElement, targetOid)) {
                // Generate JSX string for this element
                // We wrap it in a program to generate valid code, then extract the expression
                result = recast.print(path.node).code;
                path.stop();
            }
        },
    });

    return result;
}
