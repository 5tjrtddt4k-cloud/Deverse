
import { describe, expect, test } from "bun:test";
import { transformCode } from "../src/lib/parser/transform";
import type { InsertAction, DeleteAction, TextAction } from "../src/types/actions";
import { OID_ATTRIBUTE } from "../src/lib/parser/oid";

describe("Week 8 Comprehensive Tests", () => {
    // ===========================================
    // INSERT ELEMENT
    // ===========================================
    describe("Insert Transformation", () => {
        const code = `
        export default function Page() {
            return (
                <div ${OID_ATTRIBUTE}="root">
                    <h1 ${OID_ATTRIBUTE}="h1">Hello</h1>
                </div>
            );
        }
        `;

        test("should insert an element", () => {
            const action: InsertAction = {
                type: 'insert',
                id: 'insert-1',
                timestamp: Date.now(),
                targetOid: 'root',
                filePath: 'test.tsx',
                description: 'Insert button',
                parentOid: 'root',

                insertIndex: 1, // After h1
                before: null,
                after: {
                    jsx: '<button>Click Me</button>',
                    newOid: 'btn-new'
                }
            };

            const result = transformCode(code, action);
            expect(result).not.toBeNull();
            expect(result!).toContain(`${OID_ATTRIBUTE}="btn-new"`);
            expect(result!).toContain('Click Me');

            // Check position roughly
            const h1Index = result!.indexOf('Hello');
            const btnIndex = result!.indexOf('Click Me');
            expect(btnIndex).toBeGreaterThan(h1Index);
        });
    });

    // ===========================================
    // DELETE ELEMENT
    // ===========================================
    describe("Delete Transformation", () => {
        const code = `
        export default function Page() {
            return (
                <div ${OID_ATTRIBUTE}="root">
                    <h1 ${OID_ATTRIBUTE}="h1">Hello</h1>
                    <p ${OID_ATTRIBUTE}="p1">Paragraph</p>
                    <button ${OID_ATTRIBUTE}="btn">Click</button>
                </div>
            );
        }
        `;

        test("should delete an element", () => {
            const action: DeleteAction = {
                type: 'delete',
                id: 'del-1',
                timestamp: Date.now(),
                targetOid: 'p1',
                filePath: 'test.tsx',
                description: 'Delete p',
                before: {
                    jsx: `<p ${OID_ATTRIBUTE}="p1">Paragraph</p>`,
                    parentOid: 'root',
                    index: 1
                },
                after: null
            };

            const result = transformCode(code, action);
            expect(result).not.toContain('Paragraph');
            expect(result).toContain('Hello');
            expect(result).toContain('Click');
        });

        test("should restore an element (undo delete)", () => {
            // Simulating an inverted delete action for Undo
            // Inverted delete has after occupied, before null usually?
            // "Undo" of delete is effectively an insert, but we handle it via DeleteAction with 'after' populated?
            // Let's check applyDeleteTransform implementation.
            // if (action.after) { ... restore ... }

            const action = {
                type: 'delete',
                id: 'undo-del-1',
                timestamp: Date.now(),
                targetOid: 'p1',
                filePath: 'test.tsx',
                description: 'Undo Delete p',
                before: null,
                after: {
                    jsx: `<p ${OID_ATTRIBUTE}="p1">Paragraph</p>`,
                    parentOid: 'root',
                    index: 1
                }
            } as unknown as DeleteAction;

            // Code without the paragraph
            const codeWithoutP = `
            export default function Page() {
                return (
                    <div ${OID_ATTRIBUTE}="root">
                        <h1 ${OID_ATTRIBUTE}="h1">Hello</h1>
                        <button ${OID_ATTRIBUTE}="btn">Click</button>
                    </div>
                );
            }
            `;

            const result = transformCode(codeWithoutP, action);
            expect(result).not.toBeNull();
            expect(result!).toContain('Paragraph');

            // Should be between h1 and button (index 1)
            const h1Index = result!.indexOf('Hello');
            const pIndex = result!.indexOf('Paragraph');
            const btnIndex = result!.indexOf('Click');

            expect(pIndex).toBeGreaterThan(h1Index);
            expect(pIndex).toBeLessThan(btnIndex);
        });
    });

    // ===========================================
    // INLINE TEXT EDITING
    // ===========================================
    describe("Text Transformation", () => {

        test("updates simple text", () => {
            const code = `<div ${OID_ATTRIBUTE}="test-1">Hello</div>`;
            const action: TextAction = {
                id: "text-1",
                timestamp: Date.now(),
                description: "Edit text",
                type: "text",
                targetOid: "test-1",
                filePath: "test.tsx",
                before: { text: "Hello" },
                after: { text: "World" }
            };

            const result = transformCode(code, action);
            expect(result).toContain(`${OID_ATTRIBUTE}="test-1">World</div>`);
        });

        test("handles newlines with <br />", () => {
            const code = `<div ${OID_ATTRIBUTE}="test-2">Multilines</div>`;
            const action: TextAction = {
                id: "text-2",
                timestamp: Date.now(),
                description: "Edit text",
                type: "text",
                targetOid: "test-2",
                filePath: "test.tsx",
                before: { text: "Multilines" },
                after: { text: "Line 1\nLine 2" }
            };

            const result = transformCode(code, action);
            // Expect: "Line 1"<br />"Line 2"
            expect(result).toContain('Line 1');
            expect(result).toContain('<br />');
            expect(result).toContain('Line 2');
        });

        test("clears text", () => {
            const code = `<div ${OID_ATTRIBUTE}="test-3">Content</div>`;
            const action: TextAction = {
                id: "text-3",
                timestamp: Date.now(),
                description: "Edit text",
                type: "text",
                targetOid: "test-3",
                filePath: "test.tsx",
                before: { text: "Content" },
                after: { text: "" }
            };

            const result = transformCode(code, action);
            expect(result).toContain(`${OID_ATTRIBUTE}="test-3"></div>`);
        });

        test("replaces mixed content", () => {
            const code = `<div ${OID_ATTRIBUTE}="test-4"><span>Old</span> Text</div>`;
            const action: TextAction = {
                id: "text-4",
                timestamp: Date.now(),
                description: "Edit text",
                type: "text",
                targetOid: "test-4",
                filePath: "test.tsx",
                before: { text: "Old Text" },
                after: { text: "New Content" }
            };

            const result = transformCode(code, action);
            expect(result).toContain(`${OID_ATTRIBUTE}="test-4">New Content</div>`);
            expect(result).not.toContain('<span>');
        });
    });
});
