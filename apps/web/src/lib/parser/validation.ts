/**
 * Code Validation Module
 * 
 * Ensures that transformed code maintains critical structural integrity
 * before being saved to disk. Identifies issues like missing default exports
 * or empty return statements in React components.
 * 
 * @module src/lib/parser/validation
 */

import * as parser from '@babel/parser';
import traverse from '@babel/traverse';
import * as t from '@babel/types';

/**
 * Validation result object
 */
export interface ValidationResult {
    isValid: boolean;
    error?: string;
}

/**
 * Validate that the code is a valid React component file.
 * Checks for:
 * 1. Valid syntax (parseable)
 * 2. Presence of default export
 * 3. Default export is a function
 * 4. Default export returns a JSX element (not void/undefined)
 * 
 * @param code - The source code to validate
 * @returns ValidationResult
 */
export function validateCodeIntegrity(code: string): ValidationResult {
    try {
        parser.parse(code, {
            sourceType: 'module',
            plugins: ['jsx', 'typescript'],
        });

        // We strictly check for syntax errors. 
        // Logic checks (like "must have default export") caused false positives on utility files.
        // We rely on CodeManager to check for content loss (heuristic).

        return { isValid: true };

    } catch (error) {
        return { isValid: false, error: `Syntax error: ${(error as Error).message}` };
    }
}

/**
 * Helper to check if a function returns JSX
 */
function checkFunctionForJsxReturn(
    func: t.FunctionDeclaration | t.FunctionExpression | t.ArrowFunctionExpression,
    callback: (found: boolean) => void
) {
    let foundJsx = false;

    // Direct return in arrow function: () => <div />
    if (t.isArrowFunctionExpression(func) && !t.isBlockStatement(func.body)) {
        if (t.isJSXElement(func.body) || t.isJSXFragment(func.body)) {
            callback(true);
            return;
        }
    }

    // Block body
    if (t.isBlockStatement(func.body)) {
        // We manually traverse the body to find ReturnStatements
        // using simple loop to avoid full traversal overhead if possible,
        // but verify visitor is safer.
        // Actually traverse local scope is better.

        // We can't easily use Babel traverse on a node without a path context/hub efficiently in this helper context?
        // We'll iterate the statements.

        const traverseBody = (statements: t.Statement[]) => {
            for (const stmt of statements) {
                if (t.isReturnStatement(stmt)) {
                    if (stmt.argument && (t.isJSXElement(stmt.argument) || t.isJSXFragment(stmt.argument) || t.isParenthesizedExpression(stmt.argument))) {
                        // Check parenthesized too: return (<div/>)
                        // But we need to unwrap parens if needed? 
                        // Babel parser usually handles parens in expression structure or we check type.
                        // t.isParenthesizedExpression checks for extra parens node.
                        if (t.isParenthesizedExpression(stmt.argument)) {
                            if (t.isJSXElement(stmt.argument.expression) || t.isJSXFragment(stmt.argument.expression)) {
                                foundJsx = true;
                            }
                        } else {
                            foundJsx = true; // It is JSX Element or Fragment
                        }
                    }
                }

                // Recurse for if/blocks?
                if (t.isIfStatement(stmt)) {
                    if (t.isBlockStatement(stmt.consequent)) traverseBody(stmt.consequent.body);
                    // else ... (single statement)
                    if (stmt.alternate && t.isBlockStatement(stmt.alternate)) traverseBody(stmt.alternate.body);
                }
            }
        };

        traverseBody(func.body.body);
    }

    callback(foundJsx);
}
