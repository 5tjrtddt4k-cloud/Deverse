/**
 * Parser Transform Unit Tests
 * 
 * Comprehensive unit tests for AST transformation functions.
 * Tests all 5 transform types: style, text, move, insert, delete.
 * 
 * @see execution_table.md Task P.5
 * @module tests/parser/transform.test.ts
 * 
 * Run with: bun test tests/parser/transform.test.ts
 */

import { describe, test, expect } from 'bun:test';
import { transformCode, getClassName, getInlineStyles, getElementPosition, getElementJsx } from '@/lib/parser/transform';
import type { StyleAction, TextAction, MoveAction, InsertAction, DeleteAction } from '@/types/actions';

// ============================================================================
// Test Fixtures
// ============================================================================

const OID_ATTR = 'data-dev-id';

/**
 * Helper to create a minimal action with required fields for testing.
 * Uses Partial for input since tests only specify relevant fields.
 */
function createTestAction<T extends { id?: string; timestamp?: number; filePath?: string }>(
    overrides: Omit<T, 'id' | 'timestamp' | 'filePath'> & Partial<T>
): T {
    return {
        id: 'test-action-id',
        timestamp: Date.now(),
        filePath: 'test.tsx',
        ...overrides,
    } as T;
}

/**
 * Helper that calls transformCode and asserts it succeeded (returns non-null).
 * Used for tests that expect the transform to succeed.
 */
function transformCodeSuccess(code: string, action: Parameters<typeof transformCode>[1]): string {
    const result = transformCode(code, action);
    if (result === null) {
        throw new Error(`transformCode returned null for action: ${action.type}`);
    }
    return result;
}

// ============================================================================
// Style Transform Tests
// ============================================================================

describe('Parser Transform: applyStyleTransform', () => {
    describe('className handling', () => {
        test('should add className to element without one', () => {
            const code = `<div ${OID_ATTR}="abc123">Hello</div>`;
            const action = createTestAction<StyleAction>({
                type: 'style',
                targetOid: 'abc123',
                description: 'Add className',
                before: { className: '' },
                after: { className: 'text-red-500' },
            });

            const result = transformCodeSuccess(code, action);
            expect(result).toContain('className="text-red-500"');
        });

        test('should update existing className', () => {
            const code = `<div ${OID_ATTR}="abc123" className="bg-white">Hello</div>`;
            const action = createTestAction<StyleAction>({
                type: 'style',
                targetOid: 'abc123',
                description: 'Update className',
                before: { className: 'bg-white' },
                after: { className: 'bg-white text-lg font-bold' },
            });

            const result = transformCodeSuccess(code, action);
            expect(result).toContain('className="bg-white text-lg font-bold"');
            expect(result).not.toMatch(/className="bg-white"[^text]/);
        });

        test('should replace className entirely', () => {
            const code = `<div ${OID_ATTR}="abc123" className="old-class">Hello</div>`;
            const action = createTestAction<StyleAction>({
                type: 'style',
                targetOid: 'abc123',
                description: 'Replace className',
                before: { className: 'old-class' },
                after: { className: 'new-class' },
            });

            const result = transformCodeSuccess(code, action);
            expect(result).toContain('className="new-class"');
            expect(result).not.toContain('old-class');
        });

        test('should handle empty className (remove)', () => {
            const code = `<div ${OID_ATTR}="abc123" className="bg-red-500">Hello</div>`;
            const action = createTestAction<StyleAction>({
                type: 'style',
                targetOid: 'abc123',
                description: 'Remove className',
                before: { className: 'bg-red-500' },
                after: { className: '' },
            });

            const result = transformCodeSuccess(code, action);
            expect(result).toContain('className=""');
        });
    });

    describe('inline styles handling', () => {
        test('should add inline style object to element without style', () => {
            const code = `<div ${OID_ATTR}="abc123">Hello</div>`;
            const action = createTestAction<StyleAction>({
                type: 'style',
                targetOid: 'abc123',
                description: 'Add inline styles',
                before: { inlineStyles: {} },
                after: { inlineStyles: { color: 'red', fontSize: '16px' } },
            });

            const result = transformCodeSuccess(code, action);
            expect(result).toContain('style={');
            expect(result).toContain('color');
            expect(result).toContain('fontSize');
        });

        test('should update existing inline styles', () => {
            const code = `<div ${OID_ATTR}="abc123" style={{ color: 'blue' }}>Hello</div>`;
            const action = createTestAction<StyleAction>({
                type: 'style',
                targetOid: 'abc123',
                description: 'Update inline styles',
                before: { inlineStyles: { color: 'blue' } },
                after: { inlineStyles: { color: 'red', fontSize: '20px' } },
            });

            const result = transformCodeSuccess(code, action);
            expect(result).toContain('"red"');
            expect(result).toContain('"20px"');
        });

        test('should handle camelCase style properties', () => {
            const code = `<div ${OID_ATTR}="abc123">Hello</div>`;
            const action = createTestAction<StyleAction>({
                type: 'style',
                targetOid: 'abc123',
                description: 'Add camelCase styles',
                before: { inlineStyles: {} },
                after: { inlineStyles: { backgroundColor: '#fff', marginTop: '10px' } },
            });

            const result = transformCodeSuccess(code, action);
            expect(result).toContain('backgroundColor');
            expect(result).toContain('marginTop');
        });
    });

    describe('combined className and styles', () => {
        test('should apply both className and inline styles', () => {
            const code = `<div ${OID_ATTR}="abc123">Hello</div>`;
            const action = createTestAction<StyleAction>({
                type: 'style',
                targetOid: 'abc123',
                description: 'Add both className and styles',
                before: { className: '', inlineStyles: {} },
                after: { className: 'container', inlineStyles: { padding: '10px' } },
            });

            const result = transformCodeSuccess(code, action);
            expect(result).toContain('className="container"');
            expect(result).toContain('style={');
            expect(result).toContain('padding');
        });
    });

    describe('element targeting', () => {
        test('should only modify element with matching OID', () => {
            const code = `<><div ${OID_ATTR}="abc123" className="first">First</div><div ${OID_ATTR}="xyz789" className="second">Second</div></>`;
            const action = createTestAction<StyleAction>({
                type: 'style',
                targetOid: 'abc123',
                description: 'Modify first only',
                before: { className: 'first' },
                after: { className: 'modified' },
            });

            const result = transformCodeSuccess(code, action);
            expect(result).toContain('className="modified"');
            expect(result).toContain('className="second"'); // Unchanged
        });

        test('should handle nested elements', () => {
            const code = `
                <div ${OID_ATTR}="parent">
                    <span ${OID_ATTR}="child" className="inner">Nested</span>
                </div>
            `;
            const action = createTestAction<StyleAction>({
                type: 'style',
                targetOid: 'child',
                description: 'Modify nested element',
                before: { className: 'inner' },
                after: { className: 'updated-inner' },
            });

            const result = transformCodeSuccess(code, action);
            expect(result).toContain('className="updated-inner"');
        });
    });
});

// ============================================================================
// Text Transform Tests
// ============================================================================

describe('Parser Transform: applyTextTransform', () => {
    test('should update simple text content', () => {
        const code = `<p ${OID_ATTR}="abc123">Old text</p>`;
        const action = createTestAction<TextAction>({
            type: 'text',
            targetOid: 'abc123',
            description: 'Update text',
            before: { text: 'Old text' },
            after: { text: 'New text' },
        });

        const result = transformCodeSuccess(code, action);
        expect(result).toContain('New text');
        expect(result).not.toContain('Old text');
    });

    test('should handle multiline text with newlines', () => {
        const code = `<p ${OID_ATTR}="abc123">Single line</p>`;
        const action = createTestAction<TextAction>({
            type: 'text',
            targetOid: 'abc123',
            description: 'Add multiline text',
            before: { text: 'Single line' },
            after: { text: 'Line 1\nLine 2\nLine 3' },
        });

        const result = transformCodeSuccess(code, action);
        expect(result).toContain('Line 1');
        expect(result).toContain('Line 2');
        expect(result).toContain('Line 3');
        expect(result).toContain('<br');
    });

    test('should handle empty text', () => {
        const code = `<span ${OID_ATTR}="abc123">Remove me</span>`;
        const action = createTestAction<TextAction>({
            type: 'text',
            targetOid: 'abc123',
            description: 'Clear text',
            before: { text: 'Remove me' },
            after: { text: '' },
        });

        const result = transformCodeSuccess(code, action);
        expect(result).not.toContain('Remove me');
    });

    test('should handle special characters', () => {
        const code = `<p ${OID_ATTR}="abc123">Plain</p>`;
        const action = createTestAction<TextAction>({
            type: 'text',
            targetOid: 'abc123',
            description: 'Add special chars',
            before: { text: 'Plain' },
            after: { text: 'Hello & Welcome <Guest>' },
        });

        const result = transformCodeSuccess(code, action);
        expect(result).toContain('Hello & Welcome');
    });

    test('should update text in nested element', () => {
        const code = `
            <div ${OID_ATTR}="parent">
                <h1 ${OID_ATTR}="title">Old Title</h1>
                <p ${OID_ATTR}="content">Content here</p>
            </div>
        `;
        const action = createTestAction<TextAction>({
            type: 'text',
            targetOid: 'title',
            description: 'Update title',
            before: { text: 'Old Title' },
            after: { text: 'New Title' },
        });

        const result = transformCodeSuccess(code, action);
        expect(result).toContain('New Title');
        expect(result).toContain('Content here'); // Unchanged
    });
});

// ============================================================================
// Move Transform Tests
// ============================================================================

describe('Parser Transform: applyMoveTransform', () => {
    test('should move element to different parent', () => {
        const code = `<><div ${OID_ATTR}="parent1"><span ${OID_ATTR}="child1">Move me</span></div><div ${OID_ATTR}="parent2"></div></>`;
        const action = createTestAction<MoveAction>({
            type: 'move',
            targetOid: 'child1',
            description: 'Move to parent2',
            before: { parentOid: 'parent1', index: 0 },
            after: { parentOid: 'parent2', index: 0 },
        });

        const result = transformCodeSuccess(code, action);
        // child1 should now be inside parent2  
        expect(result).toMatch(/parent2[^>]*>[\s\S]*child1/);
        // child1 should not be in parent1 anymore
        expect(result).not.toMatch(/parent1[^>]*>[\s\S]*child1[\s\S]*<\/div>[\s\S]*parent2/);
    });

    test('should reorder element within same parent', () => {
        const code = `
            <div ${OID_ATTR}="parent">
                <span ${OID_ATTR}="first">First</span>
                <span ${OID_ATTR}="second">Second</span>
                <span ${OID_ATTR}="third">Third</span>
            </div>
        `;
        const action = createTestAction<MoveAction>({
            type: 'move',
            targetOid: 'third',
            description: 'Move third to first position',
            before: { parentOid: 'parent', index: 2 },
            after: { parentOid: 'parent', index: 0 },
        });

        const result = transformCodeSuccess(code, action);
        // third should appear before first
        expect(result).toMatch(/third[\s\S]*first/);
    });

    test('should skip if position unchanged', () => {
        const code = `
            <div ${OID_ATTR}="parent">
                <span ${OID_ATTR}="child">Child</span>
            </div>
        `;
        const action = createTestAction<MoveAction>({
            type: 'move',
            targetOid: 'child',
            description: 'No change',
            before: { parentOid: 'parent', index: 0 },
            after: { parentOid: 'parent', index: 0 },
        });

        const result = transformCodeSuccess(code, action);
        expect(result).toContain('child');
    });
});

// ============================================================================
// Insert Transform Tests  
// ============================================================================

describe('Parser Transform: applyInsertTransform', () => {
    test('should insert new element into empty parent', () => {
        const code = `<div ${OID_ATTR}="parent"></div>`;
        const action = createTestAction<InsertAction>({
            type: 'insert',
            targetOid: 'new123',
            parentOid: 'parent',
            insertIndex: 0,
            description: 'Insert button',
            before: null,
            after: {
                jsx: '<button>Click me</button>',
                newOid: 'new123',
            },
        });

        const result = transformCodeSuccess(code, action);
        expect(result).toContain('<button');
        expect(result).toContain('Click me');
        expect(result).toContain(`${OID_ATTR}="new123"`);
    });

    test('should insert element at specific index', () => {
        const code = `
            <div ${OID_ATTR}="parent">
                <span ${OID_ATTR}="first">First</span>
                <span ${OID_ATTR}="second">Second</span>
            </div>
        `;
        const action = createTestAction<InsertAction>({
            type: 'insert',
            targetOid: 'middle123',
            parentOid: 'parent',
            insertIndex: 1,
            description: 'Insert in middle',
            before: null,
            after: {
                jsx: '<span>Middle</span>',
                newOid: 'middle123',
            },
        });

        const result = transformCodeSuccess(code, action);
        expect(result).toContain('Middle');
        expect(result).toContain(`${OID_ATTR}="middle123"`);
    });

    test('should append element when index exceeds children count', () => {
        const code = `
            <div ${OID_ATTR}="parent">
                <span ${OID_ATTR}="first">First</span>
            </div>
        `;
        const action = createTestAction<InsertAction>({
            type: 'insert',
            targetOid: 'appended',
            parentOid: 'parent',
            insertIndex: 99, // Large index
            description: 'Append element',
            before: null,
            after: {
                jsx: '<span>Appended</span>',
                newOid: 'appended',
            },
        });

        const result = transformCodeSuccess(code, action);
        expect(result).toContain('Appended');
    });

    test('should insert complex nested element', () => {
        const code = `<div ${OID_ATTR}="parent"></div>`;
        const action = createTestAction<InsertAction>({
            type: 'insert',
            targetOid: 'card123',
            parentOid: 'parent',
            insertIndex: 0,
            description: 'Insert card',
            before: null,
            after: {
                jsx: '<div className="card"><h2>Title</h2><p>Content</p></div>',
                newOid: 'card123',
            },
        });

        const result = transformCodeSuccess(code, action);
        expect(result).toContain('<h2>Title</h2>');
        expect(result).toContain('<p>Content</p>');
        expect(result).toContain('className="card"');
    });
});

// ============================================================================
// Delete Transform Tests
// ============================================================================

describe('Parser Transform: applyDeleteTransform', () => {
    test('should remove element', () => {
        const code = `
            <div ${OID_ATTR}="parent">
                <span ${OID_ATTR}="delete-me">Remove this</span>
            </div>
        `;
        const action = createTestAction<DeleteAction>({
            type: 'delete',
            targetOid: 'delete-me',
            description: 'Delete element',
            before: {
                jsx: `<span ${OID_ATTR}="delete-me">Remove this</span>`,
                parentOid: 'parent',
                index: 0,
            },
            after: null,
        });

        const result = transformCodeSuccess(code, action);
        expect(result).not.toContain('delete-me');
        expect(result).not.toContain('Remove this');
        expect(result).toContain('parent'); // Parent remains
    });

    test('should remove one of multiple siblings', () => {
        const code = `
            <div ${OID_ATTR}="parent">
                <span ${OID_ATTR}="keep1">Keep 1</span>
                <span ${OID_ATTR}="delete-me">Delete me</span>
                <span ${OID_ATTR}="keep2">Keep 2</span>
            </div>
        `;
        const action = createTestAction<DeleteAction>({
            type: 'delete',
            targetOid: 'delete-me',
            description: 'Delete middle element',
            before: {
                jsx: `<span ${OID_ATTR}="delete-me">Delete me</span>`,
                parentOid: 'parent',
                index: 1,
            },
            after: null,
        });

        const result = transformCodeSuccess(code, action);
        expect(result).not.toContain('delete-me');
        expect(result).toContain('keep1');
        expect(result).toContain('keep2');
    });

    test('should remove nested element', () => {
        const code = `
            <div ${OID_ATTR}="outer">
                <div ${OID_ATTR}="inner">
                    <span ${OID_ATTR}="nested">Nested content</span>
                </div>
            </div>
        `;
        const action = createTestAction<DeleteAction>({
            type: 'delete',
            targetOid: 'nested',
            description: 'Delete nested element',
            before: {
                jsx: `<span ${OID_ATTR}="nested">Nested content</span>`,
                parentOid: 'inner',
                index: 0,
            },
            after: null,
        });

        const result = transformCodeSuccess(code, action);
        expect(result).not.toContain('nested');
        expect(result).toContain('inner');
        expect(result).toContain('outer');
    });
});

// ============================================================================
// Utility Function Tests  
// ============================================================================

describe('Parser Transform: Utility Functions', () => {
    describe('getClassName', () => {
        test('should return className value', () => {
            const code = `<div ${OID_ATTR}="abc123" className="bg-blue-500 p-4">Content</div>`;
            const result = getClassName(code, 'abc123');
            expect(result).toBe('bg-blue-500 p-4');
        });

        test('should return null if no className', () => {
            const code = `<div ${OID_ATTR}="abc123">Content</div>`;
            const result = getClassName(code, 'abc123');
            expect(result).toBeNull();
        });

        test('should return null if OID not found', () => {
            const code = `<div ${OID_ATTR}="abc123" className="test">Content</div>`;
            const result = getClassName(code, 'nonexistent');
            expect(result).toBeNull();
        });
    });

    describe('getInlineStyles', () => {
        test('should return inline styles object', () => {
            const code = `<div ${OID_ATTR}="abc123" style={{ color: 'red', fontSize: '16px' }}>Content</div>`;
            const result = getInlineStyles(code, 'abc123');
            expect(result).toEqual({ color: 'red', fontSize: '16px' });
        });

        test('should return null if no style', () => {
            const code = `<div ${OID_ATTR}="abc123">Content</div>`;
            const result = getInlineStyles(code, 'abc123');
            expect(result).toBeNull();
        });
    });

    describe('getElementPosition', () => {
        test('should return parent OID and index', () => {
            const code = `
                <div ${OID_ATTR}="parent">
                    <span ${OID_ATTR}="first">First</span>
                    <span ${OID_ATTR}="second">Second</span>
                </div>
            `;
            const result = getElementPosition(code, 'second');
            expect(result).toEqual({ parentOid: 'parent', index: 1 });
        });

        test('should return null for root element', () => {
            const code = `<div ${OID_ATTR}="root">Content</div>`;
            const result = getElementPosition(code, 'root');
            expect(result).toBeNull();
        });
    });

    describe('getElementJsx', () => {
        test('should return JSX string for element', () => {
            const code = `<div ${OID_ATTR}="abc123" className="test">Hello</div>`;
            const result = getElementJsx(code, 'abc123');
            expect(result).toContain('div');
            expect(result).toContain('className="test"');
            expect(result).toContain('Hello');
        });

        test('should return null if not found', () => {
            const code = `<div ${OID_ATTR}="abc123">Content</div>`;
            const result = getElementJsx(code, 'nonexistent');
            expect(result).toBeNull();
        });
    });
});

// ============================================================================
// Edge Cases
// ============================================================================

describe('Parser Transform: Edge Cases', () => {
    test('should handle TypeScript JSX', () => {
        const code = `
            interface Props { name: string }
            const Component: React.FC<Props> = ({ name }) => (
                <div ${OID_ATTR}="typed" className="old">{name}</div>
            );
        `;
        const action = createTestAction<StyleAction>({
            type: 'style',
            targetOid: 'typed',
            description: 'Update TypeScript component',
            before: { className: 'old' },
            after: { className: 'new' },
        });

        const result = transformCodeSuccess(code, action);
        expect(result).toContain('className="new"');
        expect(result).toContain('React.FC<Props>');
    });

    test('should handle JSX fragments', () => {
        const code = `
            <>
                <div ${OID_ATTR}="frag-child" className="inside-frag">Inside Fragment</div>
            </>
        `;
        const action = createTestAction<StyleAction>({
            type: 'style',
            targetOid: 'frag-child',
            description: 'Update element in fragment',
            before: { className: 'inside-frag' },
            after: { className: 'updated-frag' },
        });

        const result = transformCodeSuccess(code, action);
        expect(result).toContain('className="updated-frag"');
    });

    test('should handle self-closing elements', () => {
        const code = `<input ${OID_ATTR}="input1" className="input-old" />`;
        const action = createTestAction<StyleAction>({
            type: 'style',
            targetOid: 'input1',
            description: 'Update self-closing',
            before: { className: 'input-old' },
            after: { className: 'input-new' },
        });

        const result = transformCodeSuccess(code, action);
        expect(result).toContain('className="input-new"');
    });

    test('should handle expression containers in attributes', () => {
        const code = `<div ${OID_ATTR}="dynamic" className={styles.container}>Content</div>`;
        const action = createTestAction<StyleAction>({
            type: 'style',
            targetOid: 'dynamic',
            description: 'Replace dynamic className',
            before: { className: '' },
            after: { className: 'static-class' },
        });

        const result = transformCodeSuccess(code, action);
        expect(result).toContain('className="static-class"');
    });

    test('should preserve other attributes', () => {
        const code = `<button ${OID_ATTR}="btn" onClick={handleClick} disabled={isDisabled} className="old">Click</button>`;
        const action = createTestAction<StyleAction>({
            type: 'style',
            targetOid: 'btn',
            description: 'Update preserving attrs',
            before: { className: 'old' },
            after: { className: 'new' },
        });

        const result = transformCodeSuccess(code, action);
        expect(result).toContain('className="new"');
        expect(result).toContain('onClick={handleClick}');
        expect(result).toContain('disabled={isDisabled}');
    });

    test('should handle unknown action type gracefully', () => {
        const code = `<div ${OID_ATTR}="test">Content</div>`;
        const action = {
            id: 'test',
            type: 'unknown-type' as any,
            timestamp: Date.now(),
            filePath: 'test.tsx',
            targetOid: 'test',
            description: 'Unknown action',
            before: {},
            after: {},
        };

        // Should return null (blocked) for unknown action types
        const result = transformCode(code, action);
        expect(result).toBeNull();
    });
});
