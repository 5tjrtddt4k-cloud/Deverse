/// <reference types="bun-types" />
import { describe, it, expect, beforeEach, mock, spyOn } from "bun:test";
import { EditorEngine } from "../src/stores/editor/EditorEngine";
import { ElementsManager } from "../src/stores/editor/ElementsManager";
import { FrameManager } from "../src/stores/editor/FrameManager";
import { transformCode, getElementPosition } from "../src/lib/parser/transform";
import { createAction, type MoveAction } from "../src/types/actions";
import type { LayerNode } from "../src/types/preload";

// Mock Penpal
const mockPreloadMethods = {
    highlightElement: mock(() => Promise.resolve()),
    clearHighlight: mock(() => Promise.resolve()),
    updateStyle: mock(() => Promise.resolve()),
    getComputedStyles: mock(() => Promise.resolve({ color: 'red' })),
    scrollToElement: mock(() => Promise.resolve()),
    processDom: mock(() => Promise.resolve([] as LayerNode[])),
    selectElement: mock(() => Promise.resolve()),
};

const mockConnectToFrame = mock((iframe: HTMLIFrameElement, methods: any) => {
    return Promise.resolve(mockPreloadMethods);
});

// Mock module imports
mock.module("@/lib/penpal/connection", () => ({
    connectToFrame: mockConnectToFrame,
    disconnectFrame: mock(() => { }),
}));

// Mock WebSocket
class MockWebSocket {
    send() { }
    close() { }
}
global.WebSocket = MockWebSocket as any;
global.HTMLIFrameElement = class HTMLIFrameElement {
    contentWindow = { postMessage: () => { } };
} as any;

describe("Week 7 Comprehensive Tests (Drag & Drop + Layers)", () => {
    let engine: EditorEngine;

    beforeEach(() => {
        engine = new EditorEngine();
        mockConnectToFrame.mockClear();
    });

    // ============================================================================
    // TASK 4.3 & 4.5: ELEMENTS MANAGER (Drag State)
    // ============================================================================
    describe("DragManager", () => {
        it("should initialize with default drag state", () => {
            const { dragManager } = engine;
            expect(dragManager.dragState.isDragging).toBe(false);
            expect(dragManager.dragState.dragOid).toBeNull();
            expect(dragManager.dragState.dropTarget).toBeNull();
        });

        it("should handle startDrag", () => {
            const { dragManager } = engine;
            dragManager.startDrag("oid-1");
            expect(dragManager.dragState.isDragging).toBe(true);
            expect(dragManager.dragState.dragOid).toBe("oid-1");
        });

        it("should handle updateDrag", () => {
            const { dragManager } = engine;
            dragManager.startDrag("oid-1");

            dragManager.updateDrag(100, 200, { parentOid: "parent-1", index: 2 });

            expect(dragManager.dragState.ghostPosition).toEqual({ x: 100, y: 200 });
            expect(dragManager.dragState.dropTarget).toEqual({ parentOid: "parent-1", index: 2 });
        });

        it("should handle endDrag", () => {
            const { dragManager } = engine;
            dragManager.startDrag("oid-1");
            dragManager.endDrag();

            expect(dragManager.dragState.isDragging).toBe(false);
            expect(dragManager.dragState.dragOid).toBeNull();
            expect(dragManager.dragState.dropTarget).toBeNull();
        });
    });

    // ============================================================================
    // TASK 4.3: FRAME MANAGER (Drag Callbacks)
    // ============================================================================
    describe("FrameManager (Drag Integration)", () => {
        it("should wire up drag events to DragManager", async () => {
            const { frameManager, elementsManager, dragManager } = engine;

            // Register and connect frame (triggering ParentMethods setup)
            frameManager.registerFrame("main", "http://test.com");
            frameManager.setFrameIframe("main", new HTMLIFrameElement());

            // Mock valid layer tree for findParentNode used in onDragEnd
            elementsManager.layerTree = [
                {
                    oid: "parent-1",
                    tagName: "div",
                    children: [
                        { oid: "child-1", tagName: "span", children: [] },
                        { oid: "child-2", tagName: "span", children: [] } // dragging this
                    ]
                } as any
            ];

            // Access connection to get passed methods (mock implementation detail)
            // Since we can't easily grab the closure passed to connectToFrame without inspecting calls:
            await frameManager.connectFrame("main");

            // Get the methods passed to connectToFrame
            const calls = mockConnectToFrame.mock.calls;
            const parentMethods = calls[0][1]; // 2nd arg is methods

            expect(parentMethods.onDragStart).toBeDefined();
            expect(parentMethods.onDragMove).toBeDefined();
            expect(parentMethods.onDragEnd).toBeDefined();

            // 1. Simulate Drag Start
            parentMethods.onDragStart("child-2");
            expect(dragManager.dragState.isDragging).toBe(true);
            expect(dragManager.dragState.dragOid).toBe("child-2");

            // 2. Simulate Drag Move
            parentMethods.onDragMove(50, 50, { parentOid: "parent-1", index: 0 });
            expect(dragManager.dragState.dropTarget).toEqual({ parentOid: "parent-1", index: 0 });

            // 3. Simulate Drag End (Should record action)
            // Spy on recordAction
            const recordSpy = spyOn(engine.actionManager, 'recordAction'); // Bun doesn't have spyOn in global imports normally, might need expect.spyOn or mock
            // Actually Bun has mock(), let's replace the method
            engine.actionManager.recordAction = mock(() => Promise.resolve(true));

            parentMethods.onDragEnd({ parentOid: "parent-1", index: 0 });

            // Verify action recorded
            expect(engine.actionManager.recordAction).toHaveBeenCalled();
            const action = (engine.actionManager.recordAction as any).mock.calls[0][0];
            expect(action.type).toBe("move");
            expect(action.targetOid).toBe("child-2");
            expect(action.after).toEqual({ parentOid: "parent-1", index: 0 });

            // Verify drag state cleared
            expect(dragManager.dragState.isDragging).toBe(false);
        });
    });

    // ============================================================================
    // TASK 4.4: PARSER & TRANSFORM (Move Action)
    // ============================================================================
    describe("Parser Transform (Move Action)", () => {
        const sampleCode = `
import React from 'react';

export default function Page() {
    return (
        <div data-dev-id="parent">
            <h1 data-dev-id="child-1">Title</h1>
            <p data-dev-id="child-2">Paragraph</p>
            <button data-dev-id="child-3">Click</button>
        </div>
    );
}
`;

        it("should calculate correct element position", () => {
            const pos1 = getElementPosition(sampleCode, "child-1");
            expect(pos1).toEqual({ parentOid: "parent", index: 0 });

            const pos2 = getElementPosition(sampleCode, "child-3");
            expect(pos2).toEqual({ parentOid: "parent", index: 2 });
        });

        it("should apply move transform (reorder siblings)", () => {
            // Move child-1 (index 0) to end (index 2)
            const action: MoveAction = createAction({
                type: 'move',
                targetOid: "child-1",
                filePath: "page.tsx",
                description: "Move child-1",
                before: { parentOid: "parent", index: 0 },
                after: { parentOid: "parent", index: 2 }
            });

            // Action: after index 2 means it becomes the 3rd element (index 2).
            // Logic: 
            // Original: [Child1, Child2, Child3]
            // Move Child1 to index 2 (between 2 and end? or replace?)
            // Splice logic: Index 2 matches Child3 position?
            // "Index" usually means "insert before element at this index". 
            // If index == length, append.
            // Let's check logic: splice(index, 0, element).

            const transformed = transformCode(sampleCode, action);

            expect(transformed).not.toBeNull();
            // Minimal check: Child1 should come after Child2
            const child1Index = transformed!.indexOf('data-dev-id="child-1"');
            const child2Index = transformed!.indexOf('data-dev-id="child-2"');
            const child3Index = transformed!.indexOf('data-dev-id="child-3"');

            expect(child1Index).toBeGreaterThan(child2Index); // Moved down
        });

        it("should apply move transform (reparent)", () => {
            const nestedCode = `
                <div data-dev-id="root">
                    <div data-dev-id="parent-1">
                        <span data-dev-id="target">Move Me</span>
                    </div>
                    <div data-dev-id="parent-2">
                        <p data-dev-id="existing">Existing</p>
                    </div>
                </div>
            `;

            // Move target from parent-1 to parent-2 (index 1, after existing)
            const action: MoveAction = createAction({
                type: 'move',
                targetOid: "target",
                filePath: "nested.tsx",
                description: "Move target to parent-2",
                before: { parentOid: "parent-1", index: 0 },
                after: { parentOid: "parent-2", index: 1 }
            });

            const transformed = transformCode(nestedCode, action);

            expect(transformed).not.toBeNull();
            // "parent-2" section starts ...
            const parent2Start = transformed!.indexOf('data-dev-id="parent-2"');
            const targetStart = transformed!.indexOf('data-dev-id="target"');
            const parent1Start = transformed!.indexOf('data-dev-id="parent-1"');

            // Should be inside parent 2 bounds typically, but string index check:
            // Target should be after parent 2 start
            expect(targetStart).toBeGreaterThan(parent2Start);
        });
    });
});
