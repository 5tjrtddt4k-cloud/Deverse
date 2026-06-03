/**
 * Week 11 Tests - Centralized Error Handling System
 * 
 * Tests for Task P.3:
 * - ErrorManager MobX store
 * - ErrorToast UI component
 * - EditorEngine integration
 * - StoreProvider hooks
 * 
 * Run with: bun test ./tests/test-week11.ts
 */

import { describe, expect, test, beforeEach } from "bun:test";

// ============================================================================
// ErrorManager Store Tests
// ============================================================================

describe("Week 11: Task P.3 - Centralized Error Handling", () => {
    describe("ErrorManager Store File", () => {
        test("ErrorManager.ts should exist", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const exists = await file.exists();
            expect(exists).toBe(true);
        });

        test("should export ErrorManager class", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("export class ErrorManager");
        });

        test("should export ErrorSeverity type", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("export type ErrorSeverity");
            expect(content).toContain("'info' | 'warning' | 'error' | 'critical'");
        });

        test("should export EditorError interface", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("export interface EditorError");
        });
    });

    describe("ErrorManager Properties", () => {
        test("should have errors array", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("errors: EditorError[] = []");
        });

        test("should have MAX_ERRORS constant", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("const MAX_ERRORS = 50");
        });

        test("should have auto-dismiss timeout constants", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("AUTO_DISMISS_INFO_MS");
            expect(content).toContain("AUTO_DISMISS_WARNING_MS");
        });
    });

    describe("ErrorManager Methods", () => {
        test("should have report method", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("report(");
            expect(content).toContain("error: Error | string");
            expect(content).toContain("severity: ErrorSeverity");
            expect(content).toContain("context?: string");
        });

        test("should have dismiss method", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("dismiss(id: string)");
        });

        test("should have dismissAll method", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("dismissAll()");
        });

        test("should have clear method", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("clear()");
        });

        test("should have generateId private method", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("generateId()");
        });

        test("should have reportExternal integration point", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("reportExternal(error: EditorError)");
            expect(content).toContain("Sentry");
        });
    });

    describe("ErrorManager Computed Properties", () => {
        test("should have activeErrors computed", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("get activeErrors()");
        });

        test("should have hasErrors computed", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("get hasErrors()");
        });

        test("should have hasActiveNotifications computed", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("get hasActiveNotifications()");
        });

        test("should have errorCounts computed", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("get errorCounts()");
        });
    });

    // ========================================================================
    // ErrorToast Component Tests
    // ========================================================================

    describe("ErrorToast Component File", () => {
        test("ErrorToast.tsx should exist", async () => {
            const file = Bun.file("./src/components/editor/ErrorToast.tsx");
            const exists = await file.exists();
            expect(exists).toBe(true);
        });

        test("should use mobx-react-lite observer", async () => {
            const file = Bun.file("./src/components/editor/ErrorToast.tsx");
            const content = await file.text();
            expect(content).toContain("from 'mobx-react-lite'");
            expect(content).toContain("observer(");
        });

        test("should use useEditorEngine hook", async () => {
            const file = Bun.file("./src/components/editor/ErrorToast.tsx");
            const content = await file.text();
            expect(content).toContain("useEditorEngine");
        });

        test("should import lucide-react icons", async () => {
            const file = Bun.file("./src/components/editor/ErrorToast.tsx");
            const content = await file.text();
            expect(content).toContain("from 'lucide-react'");
            expect(content).toContain("AlertCircle");
            expect(content).toContain("AlertTriangle");
            expect(content).toContain("Info");
            expect(content).toContain("XCircle");
        });

        test("should have severity-based styling config", async () => {
            const file = Bun.file("./src/components/editor/ErrorToast.tsx");
            const content = await file.text();
            expect(content).toContain("const severityConfig");
            expect(content).toContain("info:");
            expect(content).toContain("warning:");
            expect(content).toContain("error:");
            expect(content).toContain("critical:");
        });

        test("should have MAX_VISIBLE_TOASTS constant", async () => {
            const file = Bun.file("./src/components/editor/ErrorToast.tsx");
            const content = await file.text();
            expect(content).toContain("MAX_VISIBLE_TOASTS");
        });

        test("should export ErrorToast component", async () => {
            const file = Bun.file("./src/components/editor/ErrorToast.tsx");
            const content = await file.text();
            expect(content).toContain("export const ErrorToast");
        });

        test("should have dismiss button", async () => {
            const file = Bun.file("./src/components/editor/ErrorToast.tsx");
            const content = await file.text();
            expect(content).toContain("errorManager.dismiss(error.id)");
        });

        test("should export DismissAllErrorsButton component", async () => {
            const file = Bun.file("./src/components/editor/ErrorToast.tsx");
            const content = await file.text();
            expect(content).toContain("export const DismissAllErrorsButton");
        });
    });

    // ========================================================================
    // EditorEngine Integration Tests
    // ========================================================================

    describe("EditorEngine Integration", () => {
        test("should import ErrorManager type", async () => {
            const file = Bun.file("./src/stores/editor/EditorEngine.ts");
            const content = await file.text();
            expect(content).toContain("import type { ErrorManager as ErrorManagerType }");
        });

        test("should have errorManager property", async () => {
            const file = Bun.file("./src/stores/editor/EditorEngine.ts");
            const content = await file.text();
            expect(content).toContain("errorManager!: ErrorManagerType");
        });

        test("should require ErrorManager in initializeManagers", async () => {
            const file = Bun.file("./src/stores/editor/EditorEngine.ts");
            const content = await file.text();
            expect(content).toContain("require('./ErrorManager')");
        });

        test("should instantiate ErrorManager", async () => {
            const file = Bun.file("./src/stores/editor/EditorEngine.ts");
            const content = await file.text();
            expect(content).toContain("this.errorManager = new ErrorManager(this)");
        });

        test("should exclude errorManager from MobX observability", async () => {
            const file = Bun.file("./src/stores/editor/EditorEngine.ts");
            const content = await file.text();
            expect(content).toContain("errorManager: false");
        });
    });

    // ========================================================================
    // StoreProvider Integration Tests
    // ========================================================================

    describe("StoreProvider Integration", () => {
        test("should export useErrorManager hook", async () => {
            const file = Bun.file("./src/stores/editor/StoreProvider.tsx");
            const content = await file.text();
            expect(content).toContain("export function useErrorManager");
        });

        test("useErrorManager should return engine.errorManager", async () => {
            const file = Bun.file("./src/stores/editor/StoreProvider.tsx");
            const content = await file.text();
            expect(content).toContain("return engine.errorManager");
        });
    });

    // ========================================================================
    // Index Barrel Export Tests
    // ========================================================================

    describe("Store Index Exports", () => {
        test("should export ErrorManager from index", async () => {
            const file = Bun.file("./src/stores/editor/index.ts");
            const content = await file.text();
            expect(content).toContain("export { ErrorManager");
        });

        test("should export EditorError type from index", async () => {
            const file = Bun.file("./src/stores/editor/index.ts");
            const content = await file.text();
            expect(content).toContain("type EditorError");
        });

        test("should export ErrorSeverity type from index", async () => {
            const file = Bun.file("./src/stores/editor/index.ts");
            const content = await file.text();
            expect(content).toContain("type ErrorSeverity");
        });

        test("should export useErrorManager from index", async () => {
            const file = Bun.file("./src/stores/editor/index.ts");
            const content = await file.text();
            expect(content).toContain("useErrorManager");
        });
    });

    // ========================================================================
    // Migration Tests (verify managers use errorManager)
    // ========================================================================

    describe("Console Error Migration", () => {
        test("SandboxManager should use errorManager.report()", async () => {
            const file = Bun.file("./src/stores/editor/SandboxManager.ts");
            const content = await file.text();
            expect(content).toContain("this.engine.errorManager?.report(");
        });

        test("HistoryManager should use errorManager.report()", async () => {
            const file = Bun.file("./src/stores/editor/HistoryManager.ts");
            const content = await file.text();
            expect(content).toContain("this.engine.errorManager?.report(");
        });

        test("EditorEngine should use errorManager.report()", async () => {
            const file = Bun.file("./src/stores/editor/EditorEngine.ts");
            const content = await file.text();
            expect(content).toContain("this.errorManager?.report(");
        });
    });

    // ========================================================================
    // EditorError Interface Tests
    // ========================================================================

    describe("EditorError Interface", () => {
        test("should have id property", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("id: string");
        });

        test("should have message property", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("message: string");
        });

        test("should have severity property", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("severity: ErrorSeverity");
        });

        test("should have context optional property", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("context?: string");
        });

        test("should have timestamp property", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("timestamp: Date");
        });

        test("should have stack optional property", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("stack?: string");
        });

        test("should have dismissed property", async () => {
            const file = Bun.file("./src/stores/editor/ErrorManager.ts");
            const content = await file.text();
            expect(content).toContain("dismissed: boolean");
        });
    });
});

// ============================================================================
// Task P.4 - Event Bridge Migration Tests
// ============================================================================

describe("Week 11: Task P.4 - Event Bridge Migration", () => {
    describe("ElementsManager TextEditState", () => {
        test("should have textEditState property", async () => {
            const file = Bun.file("./src/stores/editor/ElementsManager.ts");
            const content = await file.text();
            expect(content).toContain("textEditState: TextEditState | null = null");
        });

        test("should export TextEditState interface", async () => {
            const file = Bun.file("./src/stores/editor/ElementsManager.ts");
            const content = await file.text();
            expect(content).toContain("export interface TextEditState");
        });

        test("should export TextEditData interface", async () => {
            const file = Bun.file("./src/stores/editor/ElementsManager.ts");
            const content = await file.text();
            expect(content).toContain("export interface TextEditData");
        });

        test("should have startTextEdit method", async () => {
            const file = Bun.file("./src/stores/editor/ElementsManager.ts");
            const content = await file.text();
            expect(content).toContain("startTextEdit(data: TextEditData)");
        });

        test("should have endTextEdit method", async () => {
            const file = Bun.file("./src/stores/editor/ElementsManager.ts");
            const content = await file.text();
            expect(content).toContain("endTextEdit()");
        });

        test("should have updateEditText method", async () => {
            const file = Bun.file("./src/stores/editor/ElementsManager.ts");
            const content = await file.text();
            expect(content).toContain("updateEditText(text: string)");
        });

        test("should have isTextEditing computed", async () => {
            const file = Bun.file("./src/stores/editor/ElementsManager.ts");
            const content = await file.text();
            expect(content).toContain("get isTextEditing()");
        });
    });

    describe("FrameManager Integration", () => {
        test("should use elementsManager.startTextEdit", async () => {
            const file = Bun.file("./src/stores/editor/FrameManager.ts");
            const content = await file.text();
            expect(content).toContain("this.engine.elementsManager.startTextEdit(info)");
        });

        test("should NOT use window.dispatchEvent for text edit", async () => {
            const file = Bun.file("./src/stores/editor/FrameManager.ts");
            const content = await file.text();
            expect(content).not.toContain("window.dispatchEvent(new CustomEvent('deverse:text-edit-start'");
        });
    });

    describe("TextEditOverlay Component", () => {
        test("should observe elementsManager.textEditState", async () => {
            const file = Bun.file("./src/components/editor/Canvas/TextEditOverlay.tsx");
            const content = await file.text();
            expect(content).toContain("elementsManager.textEditState");
        });

        test("should NOT use window.addEventListener for text edit", async () => {
            const file = Bun.file("./src/components/editor/Canvas/TextEditOverlay.tsx");
            const content = await file.text();
            expect(content).not.toContain("window.addEventListener('deverse:text-edit-start'");
        });

        test("should call elementsManager.endTextEdit on save", async () => {
            const file = Bun.file("./src/components/editor/Canvas/TextEditOverlay.tsx");
            const content = await file.text();
            expect(content).toContain("elementsManager.endTextEdit()");
        });

        test("should call elementsManager.updateEditText on change", async () => {
            const file = Bun.file("./src/components/editor/Canvas/TextEditOverlay.tsx");
            const content = await file.text();
            expect(content).toContain("elementsManager.updateEditText");
        });
    });

    describe("Store Index Exports", () => {
        test("should export TextEditState type", async () => {
            const file = Bun.file("./src/stores/editor/index.ts");
            const content = await file.text();
            expect(content).toContain("type TextEditState");
        });

        test("should export TextEditData type", async () => {
            const file = Bun.file("./src/stores/editor/index.ts");
            const content = await file.text();
            expect(content).toContain("type TextEditData");
        });
    });
});
