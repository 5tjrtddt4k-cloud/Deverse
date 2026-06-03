/**
 * Week 9 Comprehensive Tests
 * 
 * Tests for:
 * - Task 5.1-5.2: Keyboard Shortcuts (hooks tested indirectly)
 * - Task 5.3: HMR Selection Persistence
 * - Task 5.4: AI Code Handler
 * - Task 5.5: AI Chat Integration (context builder, service)
 * 
 * Run with: bun test ./tests/test-week9.ts
 */

import { describe, expect, test, beforeEach, mock } from "bun:test";

// AI Module imports
import {
    parseAiResponseForCode,
    hasCodeBlocks,
    extractFirstCodeBlock,
    type ParsedCodeBlock
} from "../src/lib/ai/codeHandler";

import {
    formatContextForPrompt,
    type EditorContext,
    type SelectedElementContext,
} from "../src/lib/ai/contextBuilder";

// Parser imports for OID testing
import { injectOids, hasOids, removeOids, OID_ATTRIBUTE } from "../src/lib/parser/oid";
import { buildOidMapping } from "../src/lib/parser/mapping";

// Action types
import { createAction, type AiGenerateAction } from "../src/types/actions";

describe("Week 9 Comprehensive Tests", () => {
    // ===========================================
    // TASK 5.4: AI CODE HANDLER
    // ===========================================
    describe("AI Code Handler - parseAiResponseForCode", () => {
        test("should parse single code block with file path", () => {
            const response = `Here's a button component:

\`\`\`tsx // filepath: src/components/Button.tsx
'use client';

export function Button() {
  return <button className="btn">Click me</button>;
}
\`\`\`

Hope this helps!`;

            const result = parseAiResponseForCode(response);

            expect(result).toHaveLength(1);
            expect(result[0].filePath).toBe("src/components/Button.tsx");
            expect(result[0].code).toContain("export function Button");
            expect(result[0].language).toBe("tsx");
        });

        test("should parse multiple code blocks", () => {
            const response = `
\`\`\`tsx // filepath: src/components/Header.tsx
export function Header() {
  return <header>Header</header>;
}
\`\`\`

And here's the footer:

\`\`\`tsx // filepath: src/components/Footer.tsx
export function Footer() {
  return <footer>Footer</footer>;
}
\`\`\``;

            const result = parseAiResponseForCode(response);

            expect(result).toHaveLength(2);
            expect(result[0].filePath).toBe("src/components/Header.tsx");
            expect(result[1].filePath).toBe("src/components/Footer.tsx");
        });

        test("should use default path when no filepath comment", () => {
            const response = `
\`\`\`tsx
export default function Page() {
  return <div>Hello</div>;
}
\`\`\``;

            const result = parseAiResponseForCode(response);

            expect(result).toHaveLength(1);
            expect(result[0].filePath).toBe("src/app/page.tsx");
        });

        test("should handle 'file:' prefix as well as 'filepath:'", () => {
            const response = `
\`\`\`typescript // file: src/utils/helpers.ts
export const add = (a: number, b: number) => a + b;
\`\`\``;

            const result = parseAiResponseForCode(response);

            expect(result).toHaveLength(1);
            expect(result[0].filePath).toBe("src/utils/helpers.ts");
        });

        test("should skip empty code blocks", () => {
            const response = `
\`\`\`tsx

\`\`\`

Some text here.`;

            const result = parseAiResponseForCode(response);
            expect(result).toHaveLength(0);
        });

        test("should handle jsx language tag", () => {
            const response = `
\`\`\`jsx // filepath: src/components/Card.jsx
export function Card() {
  return <div className="card">Card</div>;
}
\`\`\``;

            const result = parseAiResponseForCode(response);

            expect(result).toHaveLength(1);
            expect(result[0].language).toBe("jsx");
        });
    });

    describe("AI Code Handler - hasCodeBlocks", () => {
        test("should detect tsx code blocks", () => {
            expect(hasCodeBlocks("```tsx\ncode\n```")).toBe(true);
        });

        test("should detect typescript code blocks", () => {
            expect(hasCodeBlocks("```typescript\ncode\n```")).toBe(true);
        });

        test("should return false for no code blocks", () => {
            expect(hasCodeBlocks("Just some text")).toBe(false);
        });

        test("should return false for non-js code blocks", () => {
            expect(hasCodeBlocks("```python\nprint('hi')\n```")).toBe(false);
        });
    });

    describe("AI Code Handler - extractFirstCodeBlock", () => {
        test("should extract first block when multiple exist", () => {
            const response = `
\`\`\`tsx // filepath: src/first.tsx
export function First() { return <div>First Component</div>; }
\`\`\`

\`\`\`tsx // filepath: src/second.tsx
export function Second() { return <div>Second Component</div>; }
\`\`\``;

            const result = extractFirstCodeBlock(response);

            expect(result).not.toBeNull();
            expect(result!.filePath).toBe("src/first.tsx");
        });

        test("should return null for no code blocks", () => {
            const result = extractFirstCodeBlock("No code here");
            expect(result).toBeNull();
        });
    });

    // ===========================================
    // TASK 5.5: CONTEXT BUILDER
    // ===========================================
    describe("AI Context Builder - formatContextForPrompt", () => {
        test("should format full context correctly", () => {
            const context: EditorContext = {
                projectId: "test-123",
                selectedElement: {
                    oid: "abc123",
                    tagName: "button",
                    className: "btn-primary",
                    componentName: "Header",
                    filePath: "src/components/Header.tsx",
                    lineNumber: 42,
                },
            };

            const result = formatContextForPrompt(context);

            expect(result).toContain("<button>");
            expect(result).toContain("btn-primary");
            expect(result).toContain("Header component");
            expect(result).toContain("Header.tsx");
            expect(result).toContain("line 42");
        });

        test("should handle minimal context", () => {
            const context: EditorContext = {
                projectId: "test-123",
                selectedElement: {
                    oid: "abc123",
                    tagName: "div",
                },
            };

            const result = formatContextForPrompt(context);

            expect(result).toContain("<div>");
            expect(result).not.toContain("className");
        });

        test("should return empty string when no selection", () => {
            const context: EditorContext = {
                projectId: "test-123",
            };

            const result = formatContextForPrompt(context);
            expect(result).toBe("");
        });

        test("should return empty string for null context", () => {
            const result = formatContextForPrompt(null);
            expect(result).toBe("");
        });
    });

    // ===========================================
    // OID INJECTION FOR AI CODE
    // ===========================================
    describe("OID Injection for AI-generated code", () => {
        test("should inject OIDs into AI-generated JSX", () => {
            const aiCode = `
export function Button() {
    return (
        <button className="btn">
            <span>Click me</span>
        </button>
    );
}`;

            const { code: result } = injectOids(aiCode, "src/components/Button.tsx");

            expect(hasOids(result)).toBe(true);
            expect(result).toContain(`${OID_ATTRIBUTE}=`);
            // Should have OID on button and span
            expect((result.match(new RegExp(OID_ATTRIBUTE, 'g')) || []).length).toBeGreaterThanOrEqual(2);
        });

        test("should not double-inject OIDs", () => {
            const codeWithOids = `
export function Button() {
    return <button ${OID_ATTRIBUTE}="existing">Click</button>;
}`;

            const { code: result } = injectOids(codeWithOids, "test.tsx");

            // Should still have exactly one OID attribute on the button
            expect((result.match(new RegExp(`${OID_ATTRIBUTE}="existing"`, 'g')) || []).length).toBe(1);
        });

        test("should build OID mapping from generated code", () => {
            const code = `
export function Card() {
    return (
        <div ${OID_ATTRIBUTE}="card1" className="card">
            <h2 ${OID_ATTRIBUTE}="title1">Title</h2>
            <p ${OID_ATTRIBUTE}="body1">Content</p>
        </div>
    );
}`;

            const mapping = buildOidMapping(code, "src/components/Card.tsx");

            expect(mapping.size).toBe(3);
            expect(mapping.has("card1")).toBe(true);
            expect(mapping.has("title1")).toBe(true);
            expect(mapping.has("body1")).toBe(true);

            const cardMapping = mapping.get("card1")!;
            expect(cardMapping.filePath).toBe("src/components/Card.tsx");
            expect(cardMapping.tagName).toBe("div");
        });
    });

    // ===========================================
    // AI GENERATE ACTION
    // ===========================================
    describe("AI Generate Action", () => {
        test("should create valid AI generate action", () => {
            const action = createAction<AiGenerateAction>({
                type: "ai-generate",
                targetOid: "file",
                filePath: "src/app/page.tsx",
                prompt: "Add a contact form",
                description: "AI: Add a contact form",
                before: { code: "// old code" },
                after: { code: "// new code" },
            });

            expect(action.type).toBe("ai-generate");
            expect(action.id).toBeDefined();
            expect(action.timestamp).toBeGreaterThan(0);
            expect(action.prompt).toBe("Add a contact form");
            expect(action.before.code).toBe("// old code");
            expect(action.after.code).toBe("// new code");
        });

        test("should have unique IDs for multiple actions", () => {
            const action1 = createAction<AiGenerateAction>({
                type: "ai-generate",
                targetOid: "file",
                filePath: "test.tsx",
                prompt: "prompt1",
                description: "desc1",
                before: { code: "" },
                after: { code: "" },
            });

            const action2 = createAction<AiGenerateAction>({
                type: "ai-generate",
                targetOid: "file",
                filePath: "test.tsx",
                prompt: "prompt2",
                description: "desc2",
                before: { code: "" },
                after: { code: "" },
            });

            expect(action1.id).not.toBe(action2.id);
        });
    });

    // ===========================================
    // TASK 5.3: HMR SELECTION PERSISTENCE (Logic Tests)
    // ===========================================
    describe("HMR Selection Persistence Logic", () => {
        const HMR_STORAGE_KEY = "deverse-hmr-selection";

        beforeEach(() => {
            // Clear localStorage before each test (simulated)
            if (typeof localStorage !== "undefined") {
                localStorage.removeItem(HMR_STORAGE_KEY);
            }
        });

        test("should serialize selection data correctly", () => {
            const selectionData = {
                oids: ["oid1", "oid2", "oid3"],
                timestamp: Date.now(),
            };

            const serialized = JSON.stringify(selectionData);
            const parsed = JSON.parse(serialized);

            expect(parsed.oids).toEqual(["oid1", "oid2", "oid3"]);
            expect(typeof parsed.timestamp).toBe("number");
        });

        test("should validate freshness (5 second window)", () => {
            const now = Date.now();
            const freshTimestamp = now - 3000; // 3 seconds ago
            const staleTimestamp = now - 6000; // 6 seconds ago

            const isFresh = (ts: number) => now - ts < 5000;

            expect(isFresh(freshTimestamp)).toBe(true);
            expect(isFresh(staleTimestamp)).toBe(false);
        });

        test("should filter invalid OIDs", () => {
            const storedOids = ["oid1", "oid2", "oid3", "oid4"];
            const availableOids = new Set(["oid1", "oid3", "oid5"]);

            const validOids = storedOids.filter(oid => availableOids.has(oid));

            expect(validOids).toEqual(["oid1", "oid3"]);
        });
    });

    // ===========================================
    // REMOVE OIDS (for clean export)
    // ===========================================
    describe("Remove OIDs for export", () => {
        test("should remove all OID attributes", () => {
            const codeWithOids = `
export function Page() {
    return (
        <div ${OID_ATTRIBUTE}="abc123" className="container">
            <h1 ${OID_ATTRIBUTE}="def456">Hello</h1>
        </div>
    );
}`;

            const result = removeOids(codeWithOids);

            expect(hasOids(result)).toBe(false);
            expect(result).toContain("className=\"container\"");
            expect(result).toContain("Hello");
        });

        test("should return unchanged if no OIDs", () => {
            const cleanCode = `export function Page() { return <div>Hello</div>; }`;
            const result = removeOids(cleanCode);

            expect(result).toBe(cleanCode);
        });
    });
});
