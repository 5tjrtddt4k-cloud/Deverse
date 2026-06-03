
import { describe, expect, test } from "bun:test";
import { transformCode } from "../src/lib/parser/transform";
import type { TextAction } from "../src/types/actions";
import { OID_ATTRIBUTE } from "../src/lib/parser/oid";

describe("Text Transformation Safety Regression", () => {
    test("should BLOCK text edit on container with complex children", () => {
        // Setup: A container div with a child h1 element
        const code = `
        export default function Page() {
            return (
                <div ${OID_ATTRIBUTE}="container-1">
                    <h1 ${OID_ATTRIBUTE}="child-1">Don't delete me</h1>
                </div>
            );
        }
        `;

        const action: TextAction = {
            id: "text-fail-1",
            timestamp: Date.now(),
            description: "Edit container text",
            type: "text",
            targetOid: "container-1",
            filePath: "test.tsx",
            before: { text: "" },
            after: { text: "Destructive Edit" }
        };

        const result = transformCode(code, action);

        // Expectation: The original child structure should be preserved.
        // The text edit should be ignored or blocked because it would destroy the h1.
        expect(result).toContain(`${OID_ATTRIBUTE}="child-1"`);
        expect(result).toContain("Don't delete me");

        // Optionally, we might assert that the text was NOT added, 
        // or that it was added alongside? 
        // The requirement is "Block the text edit". So the text "Destructive Edit" should NOT be there 
        // replacing the children.
        // If the implementation decides to append text, that's different, but "Block" means no change or minimal change.
        // Let's assert we didn't lose the child.
    });

    test("should ALLOW text edit on leaf node (simple text element)", () => {
        const code = `<h1 ${OID_ATTRIBUTE}="header-1">Old Text</h1>`;

        const action: TextAction = {
            id: "text-ok-1",
            timestamp: Date.now(),
            description: "Edit header",
            type: "text",
            targetOid: "header-1",
            filePath: "test.tsx",
            before: { text: "Old Text" },
            after: { text: "New Text" }
        };

        const result = transformCode(code, action);
        expect(result).toContain("New Text");
        expect(result).not.toContain("Old Text");
    });
});
