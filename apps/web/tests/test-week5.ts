/// <reference types="bun-types" />
import { describe, it, expect, beforeEach, spyOn } from "bun:test";

// Import editor stores
import {
    EditorEngine,
    getEditorEngine,
    resetEditorEngine
} from '../src/stores/editor/EditorEngine';
import { ActionManager } from '../src/stores/editor/ActionManager';
import { HistoryManager } from '../src/stores/editor/HistoryManager';
import { CodeManager } from '../src/stores/editor/CodeManager';
import { ElementsManager } from '../src/stores/editor/ElementsManager';
import { SelectionManager } from '../src/stores/editor/SelectionManager';
import { DragManager } from '../src/stores/editor/DragManager';
import { FrameManager } from '../src/stores/editor/FrameManager';
import { SandboxManager } from '../src/stores/editor/SandboxManager';

// Import action types
import {
    createStyleAction,
    type StyleAction
} from '../src/types/actions';

// Import barrel exports
import * as editorExports from '../src/stores/editor';

describe("Week 5: EditorEngine & Sub-Managers", () => {

    beforeEach(() => {
        resetEditorEngine();
    });

    describe("1. Editor Engine", () => {
        it('EditorEngine class and utils exist', () => {
            expect(typeof EditorEngine).toBe('function');
            expect(typeof getEditorEngine).toBe('function');
            expect(typeof resetEditorEngine).toBe('function');
        });

        it('Singleton pattern works', () => {
            const engine1 = getEditorEngine();
            const engine2 = getEditorEngine();
            expect(engine1).toBe(engine2);
        });

        it('Initial state is correct', () => {
            const engine = getEditorEngine();
            expect(engine.projectId).toBeNull();
            expect(engine.isLoading).toBe(false);
            expect(engine.isInitialized).toBe(false);
            expect(engine.error).toBeNull();
        });

        it('Sub-managers are instantiated', () => {
            const engine = getEditorEngine();
            expect(engine.actionManager).toBeInstanceOf(ActionManager);
            expect(engine.historyManager).toBeInstanceOf(HistoryManager);
            expect(engine.codeManager).toBeInstanceOf(CodeManager);
            expect(engine.elementsManager).toBeInstanceOf(ElementsManager);
            expect(engine.selectionManager).toBeInstanceOf(SelectionManager);
            expect(engine.dragManager).toBeInstanceOf(DragManager);
            expect(engine.frameManager).toBeInstanceOf(FrameManager);
            expect(engine.sandboxManager).toBeInstanceOf(SandboxManager);
        });

        it('Error handling works', () => {
            const engine = getEditorEngine();
            engine.error = 'Test error';
            expect(engine.hasError).toBe(true);
            engine.clearError();
            expect(engine.error).toBeNull();
        });

        it('Lifecycle methods work', async () => {
            const engine = getEditorEngine();
            await engine.initProject('test-project-123');
            expect(engine.projectId).toBe('test-project-123');
            expect(engine.isInitialized).toBe(true);
            expect(engine.isLoading).toBe(false);
            expect(engine.isReady).toBe(true);

            await engine.dispose();
            expect(engine.projectId).toBeNull();
            expect(engine.isInitialized).toBe(false);
        });
    });

    describe("2. Action Manager", () => {
        it('Properties check', () => {
            const engine = getEditorEngine();
            const actionManager = engine.actionManager;
            expect(actionManager.pendingAction).toBeNull();
            expect(actionManager.isProcessing).toBe(false);
        });

        it('recordAction flow', async () => {
            const engine = getEditorEngine();
            await engine.initProject('action-test-project');
            const actionManager = engine.actionManager;

            const testAction = createStyleAction(
                'src-oid-abc',
                'src/App.tsx',
                { className: 'bg-blue-500' },
                { className: 'bg-red-500' },
                'Change background color'
            );

            // Mock readFile to return content with OID
            spyOn(engine.sandboxManager, 'readFile').mockResolvedValue('<div data-dev-id="src-oid-abc"></div>');

            const result = await actionManager.recordAction(testAction);
            expect(result).toBe(true);
            expect(engine.historyManager.undoStack.length).toBe(1);
            expect(actionManager.pendingAction).toBeNull();

            const actions = actionManager.getActions();
            expect(actions.length).toBeGreaterThanOrEqual(1);
        });

        it('Validation works', async () => {
            const engine = getEditorEngine();
            const actionManager = engine.actionManager;
            // Any cast to bypass type check for test
            const invalidAction = { type: 'style', targetOid: '' } as any;
            const result = await actionManager.recordAction(invalidAction);
            expect(result).toBe(false);
        });
    });

    describe("3. History Manager", () => {
        it('Undo/Redo flow', async () => {
            const engine = getEditorEngine();
            const historyManager = engine.historyManager;

            const action1 = createStyleAction('oid-1', 'file.tsx', { className: 'a' }, { className: 'b' }, 'Action 1');
            const action2 = createStyleAction('oid-2', 'file.tsx', { className: 'c' }, { className: 'd' }, 'Action 2');

            historyManager.push(action1);
            historyManager.push(action2);

            expect(historyManager.undoStack.length).toBe(2);
            expect(historyManager.canUndo).toBe(true);
            expect(historyManager.historySize).toBe(2);

            // Undo
            const undone = await historyManager.undo();
            expect(undone?.description).toBe('Action 2');
            expect(historyManager.undoStack.length).toBe(1);
            expect(historyManager.redoStack.length).toBe(1);
            expect(historyManager.canRedo).toBe(true);

            // Redo
            const redone = await historyManager.redo();
            expect(redone?.description).toBe('Action 2');
            expect(historyManager.undoStack.length).toBe(2);
            expect(historyManager.redoStack.length).toBe(0);
        });

        it('Export/Import history', async () => {
            const engine = getEditorEngine();
            const historyManager = engine.historyManager;
            const action = createStyleAction('oid-1', 'file.tsx', {}, {}, 'A');

            historyManager.push(action);
            const exported = historyManager.exportHistory();
            expect(typeof exported).toBe('string');

            historyManager.clear();
            expect(historyManager.undoStack.length).toBe(0);

            historyManager.importHistory(exported);
            expect(historyManager.undoStack.length).toBe(1);
        });
    });

    describe("4. Code Manager", () => {
        const engine = getEditorEngine();
        const codeManager = engine.codeManager;

        it('File operations', () => {
            codeManager.files.set('test.tsx', 'content');
            expect(codeManager.hasFile('test.tsx')).toBe(true);
            expect(codeManager.getFile('test.tsx')).toBe('content');
            expect(codeManager.filePaths).toContain('test.tsx');
        });

        it('OID mapping operations', () => {
            const mapping = {
                oid: 'test-oid',
                filePath: 'test.tsx',
                lineStart: 1,
                lineEnd: 1,
                columnStart: 0,
                columnEnd: 50,
                tagName: 'div',
                parentOid: undefined,
                componentName: undefined,
            };
            codeManager.oidMap.set('test-oid', mapping);
            expect(codeManager.getOidMapping('test-oid')).toBe(mapping);
            expect(codeManager.getFilePathForOid('test-oid')).toBe('test.tsx');
        });

        it('applyAction/revertAction stubs', async () => {
            const action = createStyleAction('test-oid', 'test.tsx', {}, {}, 'test');
            const applyResult = await codeManager.applyAction(action);
            const revertResult = await codeManager.revertAction(action);
            expect(typeof applyResult).toBe('boolean');
            expect(typeof revertResult).toBe('boolean');
        });
    });

    describe("5. Stub Managers Checks", () => {
        const engine = getEditorEngine();

        it('SelectionManager', () => {
            const sm = engine.selectionManager;
            expect(Array.isArray(sm.selectedOids)).toBe(true);
            expect(sm.hasSelection).toBe(false);
        });

        it('FrameManager', () => {
            const fm = engine.frameManager;
            // MobX ObservableMap has Map-like interface but isn't instanceof Map
            expect(typeof fm.frames.has).toBe('function');
            expect(typeof fm.frames.get).toBe('function');
            expect(typeof fm.frames.set).toBe('function');
        });

        it('SandboxManager', async () => {
            const sm = engine.sandboxManager;
            // Ensure disconnected
            sm.disconnect();
            expect(sm.status).toBe('disconnected');
            expect(sm.isConnected).toBe(false);

            await sm.connect('test');
            expect(sm.isConnected).toBe(true);
        });
    });

    describe("6. Integration Flow", () => {
        it('Record -> Undo -> Redo cycle', async () => {
            resetEditorEngine();
            const freshEngine = getEditorEngine();
            await freshEngine.initProject('integration');

            const action = createStyleAction('oid', 'file.tsx', { className: 'old' }, { className: 'new' }, 'Integration');

            // Mock code manager file
            freshEngine.codeManager.files.set('file.tsx', '<div data-dev-id="oid"/>');
            freshEngine.codeManager.oidMap.set('oid', { filePath: 'file.tsx' } as any);

            await freshEngine.actionManager.recordAction(action);
            expect(freshEngine.historyManager.undoStack.length).toBe(1);

            await freshEngine.actionManager.undo();
            expect(freshEngine.historyManager.undoStack.length).toBe(0);
            expect(freshEngine.historyManager.redoStack.length).toBe(1);

            await freshEngine.actionManager.redo();
            expect(freshEngine.historyManager.undoStack.length).toBe(1);
        });
    });

    describe("7. Barrel Exports", () => {
        it('All managers exported', () => {
            expect(editorExports).toHaveProperty('EditorEngine');
            expect(editorExports).toHaveProperty('ActionManager');
            expect(editorExports).toHaveProperty('HistoryManager');
            expect(editorExports).toHaveProperty('CodeManager');
            expect(editorExports).toHaveProperty('ElementsManager');
            expect(editorExports).toHaveProperty('SelectionManager');
            expect(editorExports).toHaveProperty('DragManager');
            expect(editorExports).toHaveProperty('FrameManager');
            expect(editorExports).toHaveProperty('SandboxManager');
        });
    });
});
