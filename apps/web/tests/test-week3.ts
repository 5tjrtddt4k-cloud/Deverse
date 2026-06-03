/// <reference types="bun-types" />
import { describe, it, expect } from "bun:test";

import { injectOids, hasOids, removeOids, OID_ATTRIBUTE } from '@/lib/parser/oid';
import { buildOidMapping, findOidAtLine, getChildOids } from '@/lib/parser/mapping';
import { transformCode, getClassName } from '@/lib/parser/transform';
import { createStyleAction, isStyleAction, invertAction, type StyleAction } from '@/types/actions';

describe("Week 3: Parser & Action Types", () => {

    describe("1. OID Generator", () => {
        const code = '<div className="container"><h1>Hello</h1><p>World</p></div>';
        const { code: injected } = injectOids(code, 'test.tsx');

        it('injectOids adds data-dev-id', () => {
            expect(injected).toContain('data-dev-id=');
        });

        it('hasOids detects OIDs', () => {
            expect(hasOids(injected)).toBe(true);
        });

        it('removeOids cleans up', () => {
            expect(hasOids(removeOids(injected))).toBe(false);
        });

        it('OID_ATTRIBUTE is correct', () => {
            expect(OID_ATTRIBUTE).toBe('data-dev-id');
        });
    });

    describe("2. OID Mapping", () => {
        const code = '<div className="container"><h1>Hello</h1><p>World</p></div>';
        const { code: injected } = injectOids(code, 'test.tsx');
        const mapping = buildOidMapping(injected, 'test.tsx');

        it('mapping has 3 elements', () => {
            expect(mapping.size).toBe(3);
        });

        it('hierarchy validation', () => {
            const divOid = [...mapping.entries()].find(([, v]) => v.tagName === 'div')?.[0];
            const h1Oid = [...mapping.entries()].find(([, v]) => v.tagName === 'h1')?.[0];

            expect(divOid).toBeDefined();
            expect(mapping.get(h1Oid!)?.parentOid).toBe(divOid);
            expect(getChildOids(mapping, divOid!).length).toBe(2);
        });

        it('findOidAtLine works', () => {
            // Usually assumes formatting, but basic check
            expect(findOidAtLine(mapping, 1)).not.toBeNull();
        });
    });

    describe("3. Code Transformer", () => {
        const code = '<div className="container"><h1>Hello</h1><p>World</p></div>';
        const { code: injected } = injectOids(code, 'test.tsx');
        const mapping = buildOidMapping(injected, 'test.tsx');
        const divOid = [...mapping.entries()].find(([, v]) => v.tagName === 'div')?.[0];

        it('style transform updates className and inline styles', () => {
            const styled = transformCode(injected, {
                id: '1', type: 'style', timestamp: Date.now(),
                targetOid: divOid!, filePath: 'test.tsx', description: 'test',
                before: { className: 'container' },
                after: { className: 'bg-blue-500 p-4', inlineStyles: { color: 'red' } }
            } as StyleAction);

            expect(styled).not.toBeNull();
            expect(styled!).toContain('bg-blue-500');
            expect(styled!).toContain('color');
            expect(getClassName(styled!, divOid!)).toBe('bg-blue-500 p-4');
        });
    });

    describe("4. Action Types", () => {
        const action = createStyleAction('test-oid', 'test.tsx', { className: 'old' }, { className: 'new' }, 'Test');

        it('createStyleAction generates valid action', () => {
            expect(action.id.length).toBe(36);
            expect(action.timestamp).toBeGreaterThan(0);
        });

        it('isStyleAction type guard', () => {
            expect(isStyleAction(action)).toBe(true);
        });

        it('invertAction swaps before/after', () => {
            const inverted = invertAction(action);
            expect(inverted.before.className).toBe('new');
            expect(inverted.after.className).toBe('old');
        });
    });
});
