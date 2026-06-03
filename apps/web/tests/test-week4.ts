/// <reference types="bun-types" />
import { describe, it, expect } from "bun:test";

import { debounce, throttle, debounceImmediate } from '@/utils/debounce';
import { createStyleAction, createTextAction, invertAction, canMergeActions, isStyleAction, type StyleAction } from '@/types/actions';
import { injectOids, hasOids } from '@/lib/parser/oid';
import { buildOidMapping, findOidAtLine } from '@/lib/parser/mapping';
import { transformCode, getClassName } from '@/lib/parser/transform';

// Component Exports
import {
    ElementsManager,
    HistoryManager,
    CodeManager,
    ActionManager,
    useElementsManager,
    useHistoryManager,
    useCodeManager,
    useActionManager
} from '@/stores';
import { SelectionOverlay } from '@/components/editor/Canvas/SelectionOverlay';
import PropertiesPanel from '@/components/editor/RightPanel/PropertiesPanel';

describe("Week 4: Comprehensive Test (Managers & Utils)", () => {

    describe("1. Debounce Utility", () => {
        it('exports functions', () => {
            expect(typeof debounce).toBe('function');
            expect(typeof throttle).toBe('function');
            expect(typeof debounceImmediate).toBe('function');
        });

        it('bounce/throttle return functions', () => {
            expect(typeof debounce(() => { }, 100)).toBe('function');
            expect(typeof throttle(() => { }, 100)).toBe('function');
        });
    });

    describe("2. Action Types", () => {
        const styleAction = createStyleAction(
            'test-oid-123',
            'src/app/page.tsx',
            { className: 'bg-blue-500', inlineStyles: { padding: '10px' } },
            { className: 'bg-red-500', inlineStyles: { padding: '20px' } },
            'Change background and padding'
        );

        it('createStyleAction sets correct properties', () => {
            expect(styleAction.type).toBe('style');
            expect(styleAction.targetOid).toBe('test-oid-123');
            expect(styleAction.filePath).toBe('src/app/page.tsx');
            expect(styleAction.id.length).toBe(36);
            expect(styleAction.before.className).toBe('bg-blue-500');
            expect(styleAction.after.inlineStyles?.padding).toBe('20px');
        });

        it('createTextAction sets correct properties', () => {
            const textAction = createTextAction('text-oid', 'file.tsx', 'Original', 'New', 'Update');
            expect(textAction.type).toBe('text');
            expect(textAction.before.text).toBe('Original');
            expect(textAction.after.text).toBe('New');
        });

        it('invertAction logic', () => {
            const inverted = invertAction(styleAction);
            expect(inverted.before.className).toBe('bg-red-500');
            expect(inverted.after.className).toBe('bg-blue-500');
            expect(inverted.description).toMatch(/^Undo:/);
            expect(inverted.id).not.toBe(styleAction.id);
        });

        it('canMergeActions logic', () => {
            const now = Date.now();
            const action1 = createStyleAction('oid-1', 'file.tsx', {}, {});
            const action2 = { ...action1, id: 'diff', timestamp: now + 100 };
            const action3 = { ...action1, id: 'diff', timestamp: now + 10000 };

            expect(canMergeActions(action1, action2)).toBe(true);
            expect(canMergeActions(action1, action3)).toBe(false);
        });

        it('isStyleAction checks type', () => {
            const textAction = createTextAction('text-oid', 'file.tsx', 'Original', 'New', 'Update');
            expect(isStyleAction(styleAction)).toBe(true);
            expect(isStyleAction(textAction)).toBe(false);
        });
    });

    describe("3. Parser Integration", () => {
        const originalCode = '<div className="container"><span>Hello</span><p>World</p></div>';
        const { code: injectedCode } = injectOids(originalCode, 'test.tsx');

        it('injectOids adds OIDs', () => {
            expect(hasOids(injectedCode)).toBe(true);
            expect((injectedCode.match(/data-dev-id/g) || []).length).toBe(3);
        });

        it('buildOidMapping builds correct map', () => {
            const mapping = buildOidMapping(injectedCode, 'test.tsx');
            expect(mapping.size).toBe(3);

            const divOid = [...mapping.entries()].find(([, v]) => v.tagName === 'div')?.[0];
            const spanOid = [...mapping.entries()].find(([, v]) => v.tagName === 'span')?.[0];

            expect(divOid).toBeDefined();
            expect(mapping.get(divOid!)?.filePath).toBe('test.tsx');
            expect(mapping.get(spanOid!)?.parentOid).toBe(divOid);
        });

        it('transformCode applies attributes', () => {
            const mapping = buildOidMapping(injectedCode, 'test.tsx');
            const divOid = [...mapping.entries()].find(([, v]) => v.tagName === 'div')?.[0];

            const styledCode = transformCode(injectedCode, {
                id: 'test-1',
                type: 'style',
                timestamp: Date.now(),
                targetOid: divOid!,
                filePath: 'test.tsx',
                description: 'Style change',
                before: { className: 'container' },
                after: { className: 'bg-blue-500 p-4' }
            } as StyleAction);

            expect(styledCode).not.toBeNull();
            expect(styledCode!).toContain('className="bg-blue-500 p-4"');
            expect(getClassName(styledCode!, divOid!)).toBe('bg-blue-500 p-4');
        });

        it('findOidAtLine works', () => {
            const multiLineCode = `
function Page() {
    return <div data-dev-id="line-test">Content</div>;
}
            `;
            const lineMapping = buildOidMapping(multiLineCode, 'multi.tsx');
            const foundOid = findOidAtLine(lineMapping, 3);
            expect(foundOid).toBe('line-test');
        });
    });

    describe("4. Store Exports Check", () => {
        it('Classes are exported', () => {
            expect(typeof ElementsManager).toBe('function');
            expect(typeof HistoryManager).toBe('function');
            expect(typeof CodeManager).toBe('function');
            expect(typeof ActionManager).toBe('function');
        });

        it('Hooks are exported', () => {
            expect(typeof useElementsManager).toBe('function');
            expect(typeof useHistoryManager).toBe('function');
            expect(typeof useCodeManager).toBe('function');
            expect(typeof useActionManager).toBe('function');
        });
    });

    describe("5. Component Exports Check", () => {
        it('SelectionOverlay exported', () => {
            expect(typeof SelectionOverlay).toMatch(/object|function/);
        });
        it('PropertiesPanel exported', () => {
            expect(typeof PropertiesPanel).toMatch(/object|function/);
        });
    });
});
