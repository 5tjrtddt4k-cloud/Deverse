
import { describe, expect, test } from "bun:test";
import { transformCode } from "../src/lib/parser/transform";
import type { TextAction } from "../src/types/actions";

describe("Text Transformation Safety", () => {
    test("It should NOT wipe out components when editing text of a container", () => {
        const code = `
            <div data-dev-id="container">
                <h1 data-dev-id="title">Hello</h1>
                <button data-dev-id="btn">Click me</button>
            </div>
        `;

        const action: TextAction = {
            id: 'test-action-1',
            timestamp: Date.now(),
            filePath: 'test.tsx',
            description: 'Test text edit on container',
            type: "text",
            targetOid: "container",
            after: { text: "New Text" },
            before: { text: "" } // Mock before state
        };

        const newCode = transformCode(code, action);

        console.log("Transformed Code:", newCode);

        // Since we're editing a container (has children), transform should BLOCK and return null
        // This is the safety guard preventing content wipe
        if (newCode === null) {
            // Transform was blocked - this is expected behavior for container edit
            console.log("Transform correctly blocked text edit on container");
            expect(true).toBe(true);
            return;
        }

        // If transform did not block, verify it didn't wipe children
        const hasTitle = newCode.includes('<h1 data-dev-id="title">');
        const hasBtn = newCode.includes('<button data-dev-id="btn">');

        expect(hasTitle).toBe(true);
        expect(hasBtn).toBe(true);
    });
});
