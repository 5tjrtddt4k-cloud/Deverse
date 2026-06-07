/**
 * Week 9 tests — OID injection/mapping, AI-generate action type, HMR selection.
 * (The lib/ai code-handler/context-builder tests were removed with that dead module.)
 *
 * Run with: bun test ./tests/test-week9.ts
 */

import { describe, expect, test, beforeEach } from "bun:test";

import { injectOids, hasOids, removeOids, OID_ATTRIBUTE } from "../src/lib/parser/oid";
import { buildOidMapping } from "../src/lib/parser/mapping";
import { createAction, type AiGenerateAction } from "../src/types/actions";

describe("Week 9 Tests", () => {
    describe("OID Injection for generated code", () => {
        test("should inject OIDs into generated JSX", () => {
            const code = `
export function Button() {
    return (
        <button className="btn">
            <span>Click me</span>
        </button>
    );
}`;

            const { code: result } = injectOids(code, "src/components/Button.tsx");

            expect(hasOids(result)).toBe(true);
            expect(result).toContain(`${OID_ATTRIBUTE}=`);
            expect((result.match(new RegExp(OID_ATTRIBUTE, "g")) || []).length).toBeGreaterThanOrEqual(2);
        });

        test("should not double-inject OIDs", () => {
            const codeWithOids = `
export function Button() {
    return <button ${OID_ATTRIBUTE}="existing">Click</button>;
}`;

            const { code: result } = injectOids(codeWithOids, "test.tsx");

            expect((result.match(new RegExp(`${OID_ATTRIBUTE}="existing"`, "g")) || []).length).toBe(1);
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

    describe("AI Generate Action type", () => {
        test("should create a valid ai-generate action", () => {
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
        });

        test("should have unique IDs for multiple actions", () => {
            const make = (prompt: string) =>
                createAction<AiGenerateAction>({
                    type: "ai-generate",
                    targetOid: "file",
                    filePath: "test.tsx",
                    prompt,
                    description: prompt,
                    before: { code: "" },
                    after: { code: "" },
                });

            expect(make("a").id).not.toBe(make("b").id);
        });
    });

    describe("HMR selection persistence logic", () => {
        const HMR_STORAGE_KEY = "deverse-hmr-selection";

        beforeEach(() => {
            if (typeof localStorage !== "undefined") localStorage.removeItem(HMR_STORAGE_KEY);
        });

        test("should validate freshness (5 second window)", () => {
            const now = Date.now();
            const isFresh = (ts: number) => now - ts < 5000;
            expect(isFresh(now - 3000)).toBe(true);
            expect(isFresh(now - 6000)).toBe(false);
        });

        test("should filter invalid OIDs", () => {
            const stored = ["oid1", "oid2", "oid3", "oid4"];
            const available = new Set(["oid1", "oid3", "oid5"]);
            expect(stored.filter((oid) => available.has(oid))).toEqual(["oid1", "oid3"]);
        });
    });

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
            expect(result).toContain('className="container"');
            expect(result).toContain("Hello");
        });

        test("should return unchanged if no OIDs", () => {
            const cleanCode = `export function Page() { return <div>Hello</div>; }`;
            expect(removeOids(cleanCode)).toBe(cleanCode);
        });
    });
});
