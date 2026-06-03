/**
 * Integration Flow Tests
 * 
 * End-to-end tests for complete edit → transform → save cycles.
 * Tests verify the full action flow through ActionManager, CodeManager, and HistoryManager.
 * 
 * @see execution_table.md Task P.6
 * @module tests/integration/action-flow.test.ts
 * 
 * Run with: bun test tests/integration/action-flow.test.ts
 */

import { describe, test, expect, beforeEach, mock } from 'bun:test';
import { transformCode } from '@/lib/parser/transform';
import { createAction, createStyleAction, createTextAction, invertAction } from '@/types/actions';
import type {
    Action,
    StyleAction,
    TextAction,
    InsertAction,
    DeleteAction,
    MoveAction
} from '@/types/actions';

// ============================================================================
// Mock Setup
// ============================================================================

/**
 * Mock SandboxManager to avoid actual WebSocket connections
 */
class MockSandboxManager {
    private files: Map<string, string> = new Map();
    public writeCallCount = 0;
    public lastWrittenFile: string | null = null;
    public lastWrittenContent: string | null = null;

    async readFile(path: string): Promise<string | null> {
        return this.files.get(path) ?? null;
    }

    async writeFile(path: string, content: string): Promise<void> {
        this.files.set(path, content);
        this.writeCallCount++;
        this.lastWrittenFile = path;
        this.lastWrittenContent = content;
    }

    setFile(path: string, content: string): void {
        this.files.set(path, content);
    }

    clear(): void {
        this.files.clear();
        this.writeCallCount = 0;
        this.lastWrittenFile = null;
        this.lastWrittenContent = null;
    }
}

/**
 * Mock HistoryManager for isolated testing
 */
class MockHistoryManager {
    private undoStack: Action[] = [];
    private redoStack: Action[] = [];

    push(action: Action): void {
        this.undoStack.push(action);
        this.redoStack = []; // Clear redo on new action
    }

    popUndo(): Action | undefined {
        return this.undoStack.pop();
    }

    peekUndo(): Action | undefined {
        return this.undoStack[this.undoStack.length - 1];
    }

    peekRedo(): Action | undefined {
        return this.redoStack[this.redoStack.length - 1];
    }

    undo(): Action | null {
        const action = this.undoStack.pop();
        if (action) {
            this.redoStack.push(action);
            return action;
        }
        return null;
    }

    redo(): Action | null {
        const action = this.redoStack.pop();
        if (action) {
            this.undoStack.push(action);
            return action;
        }
        return null;
    }

    canUndo(): boolean {
        return this.undoStack.length > 0;
    }

    canRedo(): boolean {
        return this.redoStack.length > 0;
    }

    get historySize(): number {
        return this.undoStack.length;
    }

    clear(): void {
        this.undoStack = [];
        this.redoStack = [];
    }
}

/**
 * Integration test harness that simulates the action flow
 */
class ActionFlowTestHarness {
    public sandbox: MockSandboxManager;
    public history: MockHistoryManager;
    private fileCache: Map<string, string> = new Map();

    constructor() {
        this.sandbox = new MockSandboxManager();
        this.history = new MockHistoryManager();
    }

    /**
     * Load a file into the test harness
     */
    loadFile(path: string, content: string): void {
        this.fileCache.set(path, content);
        this.sandbox.setFile(path, content);
    }

    /**
     * Get current file content
     */
    getFile(path: string): string | undefined {
        return this.fileCache.get(path);
    }

    /**
     * Simulate the full action recording flow
     * ActionManager.recordAction → CodeManager.applyAction → file write
     */
    async recordAction(action: Action): Promise<boolean> {
        const filePath = action.filePath;
        const currentCode = this.fileCache.get(filePath);

        if (!currentCode) {
            console.warn(`File not found: ${filePath}`);
            return false;
        }

        try {
            // 1. Add to history
            this.history.push(action);

            // 2. Transform code
            const newCode = transformCode(currentCode, action);

            // Check if transform was blocked
            if (newCode === null) {
                this.history.popUndo(); // Rollback history
                return false;
            }

            // 3. Update cache
            this.fileCache.set(filePath, newCode);

            // 4. Write to disk (mocked)
            await this.sandbox.writeFile(filePath, newCode);

            return true;
        } catch (error) {
            // Rollback from history on failure
            this.history.popUndo();
            return false;
        }
    }

    /**
     * Simulate undo operation
     */
    async undo(): Promise<boolean> {
        const action = this.history.undo();
        if (!action) return false;

        const filePath = action.filePath;
        const currentCode = this.fileCache.get(filePath);
        if (!currentCode) return false;

        // Create inverted action
        const invertedAction = invertAction(action);

        // Transform code
        const newCode = transformCode(currentCode, invertedAction);
        if (newCode === null) return false;

        // Update cache and write
        this.fileCache.set(filePath, newCode);
        await this.sandbox.writeFile(filePath, newCode);

        return true;
    }

    /**
     * Simulate redo operation
     */
    async redo(): Promise<boolean> {
        const action = this.history.redo();
        if (!action) return false;

        const filePath = action.filePath;
        const currentCode = this.fileCache.get(filePath);
        if (!currentCode) return false;

        // Transform code (re-apply original action)
        const newCode = transformCode(currentCode, action);
        if (newCode === null) return false;

        // Update cache and write
        this.fileCache.set(filePath, newCode);
        await this.sandbox.writeFile(filePath, newCode);

        return true;
    }

    reset(): void {
        this.fileCache.clear();
        this.sandbox.clear();
        this.history.clear();
    }
}

// ============================================================================
// Test Fixtures
// ============================================================================

const OID_ATTR = 'data-dev-id';
const TEST_FILE = 'src/app/page.tsx';

const INITIAL_CODE = `export default function Page() {
  return (
    <div ${OID_ATTR}="container" className="p-4">
      <h1 ${OID_ATTR}="heading" className="text-xl">Hello World</h1>
      <p ${OID_ATTR}="paragraph" className="text-gray-600">Welcome to the editor</p>
      <button ${OID_ATTR}="btn" className="bg-blue-500">Click me</button>
    </div>
  );
}`;

// ============================================================================
// Style Edit Flow Tests
// ============================================================================

describe('Integration: Style Edit Flow', () => {
    let harness: ActionFlowTestHarness;

    beforeEach(() => {
        harness = new ActionFlowTestHarness();
        harness.loadFile(TEST_FILE, INITIAL_CODE);
    });

    test('complete style edit flow: click → edit → action → transform → save', async () => {
        // Simulate: User clicks element, edits className in Properties Panel
        const action = createStyleAction(
            'heading',
            TEST_FILE,
            { className: 'text-xl' },
            { className: 'text-2xl font-bold' },
            'Update heading style'
        );

        // Record the action
        const result = await harness.recordAction(action);
        expect(result).toBe(true);

        // Verify file was written
        expect(harness.sandbox.writeCallCount).toBe(1);
        expect(harness.sandbox.lastWrittenFile).toBe(TEST_FILE);

        // Verify code was transformed
        const newCode = harness.getFile(TEST_FILE);
        expect(newCode).toContain('className="text-2xl font-bold"');
        expect(newCode).not.toContain('className="text-xl"');

        // Verify history was updated
        expect(harness.history.historySize).toBe(1);
        expect(harness.history.canUndo()).toBe(true);
    });

    test('multiple sequential style edits', async () => {
        // First edit
        const action1 = createStyleAction(
            'heading',
            TEST_FILE,
            { className: 'text-xl' },
            { className: 'text-2xl' },
            'Increase heading size'
        );
        await harness.recordAction(action1);

        // Second edit on same element
        const action2 = createStyleAction(
            'heading',
            TEST_FILE,
            { className: 'text-2xl' },
            { className: 'text-2xl font-bold' },
            'Add bold'
        );
        await harness.recordAction(action2);

        // Verify both edits applied
        const newCode = harness.getFile(TEST_FILE);
        expect(newCode).toContain('className="text-2xl font-bold"');
        expect(harness.history.historySize).toBe(2);
    });

    test('style edit with inline styles', async () => {
        const action = createAction<StyleAction>({
            type: 'style',
            targetOid: 'btn',
            filePath: TEST_FILE,
            description: 'Add inline styles',
            before: { className: 'bg-blue-500' },
            after: {
                className: 'bg-blue-500',
                inlineStyles: { padding: '10px', margin: '5px' }
            },
        });

        await harness.recordAction(action);

        const newCode = harness.getFile(TEST_FILE);
        expect(newCode).toContain('style={');
        expect(newCode).toContain('padding');
    });
});

// ============================================================================
// Text Edit Flow Tests
// ============================================================================

describe('Integration: Text Edit Flow', () => {
    let harness: ActionFlowTestHarness;

    beforeEach(() => {
        harness = new ActionFlowTestHarness();
        harness.loadFile(TEST_FILE, INITIAL_CODE);
    });

    test('complete text edit flow: double-click → edit → save', async () => {
        const action = createTextAction(
            'heading',
            TEST_FILE,
            'Hello World',
            'Welcome to DEVERSE',
            'Update heading text'
        );

        const result = await harness.recordAction(action);
        expect(result).toBe(true);

        const newCode = harness.getFile(TEST_FILE);
        expect(newCode).toContain('Welcome to DEVERSE');
        expect(newCode).not.toContain('Hello World');
    });

    test('text edit with multiline content', async () => {
        const action = createTextAction(
            'paragraph',
            TEST_FILE,
            'Welcome to the editor',
            'Line 1\nLine 2\nLine 3',
            'Update to multiline'
        );

        await harness.recordAction(action);

        const newCode = harness.getFile(TEST_FILE);
        expect(newCode).toContain('Line 1');
        expect(newCode).toContain('Line 2');
    });
});

// ============================================================================
// Undo/Redo Flow Tests
// ============================================================================

describe('Integration: Undo/Redo Flow', () => {
    let harness: ActionFlowTestHarness;

    beforeEach(() => {
        harness = new ActionFlowTestHarness();
        harness.loadFile(TEST_FILE, INITIAL_CODE);
    });

    test('undo reverts style change', async () => {
        // Apply action
        const action = createStyleAction(
            'heading',
            TEST_FILE,
            { className: 'text-xl' },
            { className: 'text-3xl' },
            'Make heading larger'
        );
        await harness.recordAction(action);

        // Verify change applied
        let code = harness.getFile(TEST_FILE);
        expect(code).toContain('className="text-3xl"');

        // Undo
        const undoResult = await harness.undo();
        expect(undoResult).toBe(true);

        // Verify reverted
        code = harness.getFile(TEST_FILE);
        expect(code).toContain('className="text-xl"');
        expect(code).not.toContain('className="text-3xl"');
    });

    test('redo reapplies undone change', async () => {
        // Apply action
        const action = createStyleAction(
            'btn',
            TEST_FILE,
            { className: 'bg-blue-500' },
            { className: 'bg-red-500' },
            'Change button color'
        );
        await harness.recordAction(action);

        // Undo
        await harness.undo();
        let code = harness.getFile(TEST_FILE);
        expect(code).toContain('bg-blue-500');

        // Redo
        const redoResult = await harness.redo();
        expect(redoResult).toBe(true);

        code = harness.getFile(TEST_FILE);
        expect(code).toContain('bg-red-500');
    });

    test('multiple undo/redo operations', async () => {
        // Apply 3 actions
        await harness.recordAction(createStyleAction(
            'heading', TEST_FILE,
            { className: 'text-xl' },
            { className: 'text-2xl' },
            'Step 1'
        ));

        await harness.recordAction(createStyleAction(
            'heading', TEST_FILE,
            { className: 'text-2xl' },
            { className: 'text-3xl' },
            'Step 2'
        ));

        await harness.recordAction(createStyleAction(
            'heading', TEST_FILE,
            { className: 'text-3xl' },
            { className: 'text-4xl' },
            'Step 3'
        ));

        expect(harness.history.historySize).toBe(3);

        // Undo all 3
        await harness.undo();
        await harness.undo();
        await harness.undo();

        let code = harness.getFile(TEST_FILE);
        expect(code).toContain('text-xl');

        // Redo 2
        await harness.redo();
        await harness.redo();

        code = harness.getFile(TEST_FILE);
        expect(code).toContain('text-3xl');
    });

    test('new action clears redo stack', async () => {
        // Apply action
        await harness.recordAction(createStyleAction(
            'heading', TEST_FILE,
            { className: 'text-xl' },
            { className: 'text-2xl' },
            'First edit'
        ));

        // Undo
        await harness.undo();
        expect(harness.history.canRedo()).toBe(true);

        // Record new action
        await harness.recordAction(createStyleAction(
            'heading', TEST_FILE,
            { className: 'text-xl' },
            { className: 'text-lg' },
            'Different edit'
        ));

        // Redo should now be empty
        expect(harness.history.canRedo()).toBe(false);
    });
});

// ============================================================================
// Insert Flow Tests
// ============================================================================

describe('Integration: Insert Flow', () => {
    let harness: ActionFlowTestHarness;

    beforeEach(() => {
        harness = new ActionFlowTestHarness();
        harness.loadFile(TEST_FILE, `<div ${OID_ATTR}="parent"></div>`);
    });

    test('insert new element into parent', async () => {
        const action = createAction<InsertAction>({
            type: 'insert',
            targetOid: 'new-element',
            filePath: TEST_FILE,
            parentOid: 'parent',
            insertIndex: 0,
            description: 'Insert button',
            before: null,
            after: {
                jsx: '<button className="btn">New Button</button>',
                newOid: 'new-element',
            },
        });

        const result = await harness.recordAction(action);
        expect(result).toBe(true);

        const newCode = harness.getFile(TEST_FILE);
        expect(newCode).toContain('<button');
        expect(newCode).toContain('New Button');
        expect(newCode).toContain(`${OID_ATTR}="new-element"`);
    });
});

// ============================================================================
// Delete Flow Tests
// ============================================================================

describe('Integration: Delete Flow', () => {
    let harness: ActionFlowTestHarness;
    const CODE_WITH_ELEMENT = `<div ${OID_ATTR}="parent"><span ${OID_ATTR}="to-delete">Delete me</span></div>`;

    beforeEach(() => {
        harness = new ActionFlowTestHarness();
        harness.loadFile(TEST_FILE, CODE_WITH_ELEMENT);
    });

    test('delete element removes it from code', async () => {
        const action = createAction<DeleteAction>({
            type: 'delete',
            targetOid: 'to-delete',
            filePath: TEST_FILE,
            description: 'Delete element',
            before: {
                jsx: `<span ${OID_ATTR}="to-delete">Delete me</span>`,
                parentOid: 'parent',
                index: 0,
            },
            after: null,
        });

        const result = await harness.recordAction(action);
        expect(result).toBe(true);

        const newCode = harness.getFile(TEST_FILE);
        expect(newCode).not.toContain('to-delete');
        expect(newCode).not.toContain('Delete me');
        expect(newCode).toContain('parent'); // Parent should remain
    });
});

// ============================================================================
// Move Flow Tests
// ============================================================================

describe('Integration: Move (Drag-Drop) Flow', () => {
    let harness: ActionFlowTestHarness;
    const CODE_WITH_CHILDREN = `<><div ${OID_ATTR}="parent1"><span ${OID_ATTR}="child">Move me</span></div><div ${OID_ATTR}="parent2"></div></>`;

    beforeEach(() => {
        harness = new ActionFlowTestHarness();
        harness.loadFile(TEST_FILE, CODE_WITH_CHILDREN);
    });

    test('move element to different parent', async () => {
        const action = createAction<MoveAction>({
            type: 'move',
            targetOid: 'child',
            filePath: TEST_FILE,
            description: 'Move child to parent2',
            before: { parentOid: 'parent1', index: 0 },
            after: { parentOid: 'parent2', index: 0 },
        });

        const result = await harness.recordAction(action);
        expect(result).toBe(true);

        const newCode = harness.getFile(TEST_FILE);
        // Child should now be inside parent2
        expect(newCode).toMatch(/parent2[^>]*>[^<]*<span[^>]*child/);
    });
});

// ============================================================================
// Error Handling Flow Tests
// ============================================================================

describe('Integration: Error Handling', () => {
    let harness: ActionFlowTestHarness;

    beforeEach(() => {
        harness = new ActionFlowTestHarness();
    });

    test('action on missing file returns false', async () => {
        const action = createStyleAction(
            'missing',
            'nonexistent.tsx',
            { className: 'old' },
            { className: 'new' },
            'Try to edit missing file'
        );

        const result = await harness.recordAction(action);
        expect(result).toBe(false);
        expect(harness.history.historySize).toBe(0);
    });

    test('undo with empty history returns false', async () => {
        const result = await harness.undo();
        expect(result).toBe(false);
    });

    test('redo with empty redo stack returns false', async () => {
        const result = await harness.redo();
        expect(result).toBe(false);
    });
});

// ============================================================================
// Write Count Verification
// ============================================================================

describe('Integration: File Write Verification', () => {
    let harness: ActionFlowTestHarness;

    beforeEach(() => {
        harness = new ActionFlowTestHarness();
        harness.loadFile(TEST_FILE, INITIAL_CODE);
    });

    test('each action triggers exactly one file write', async () => {
        await harness.recordAction(createStyleAction(
            'heading', TEST_FILE,
            { className: 'text-xl' },
            { className: 'text-2xl' },
            'First edit'
        ));
        expect(harness.sandbox.writeCallCount).toBe(1);

        await harness.recordAction(createStyleAction(
            'btn', TEST_FILE,
            { className: 'bg-blue-500' },
            { className: 'bg-red-500' },
            'Second edit'
        ));
        expect(harness.sandbox.writeCallCount).toBe(2);
    });

    test('undo triggers file write', async () => {
        await harness.recordAction(createStyleAction(
            'heading', TEST_FILE,
            { className: 'text-xl' },
            { className: 'text-2xl' },
            'Edit'
        ));
        expect(harness.sandbox.writeCallCount).toBe(1);

        await harness.undo();
        expect(harness.sandbox.writeCallCount).toBe(2);
    });
});
