/// <reference types="bun-types" />
import { describe, it, expect } from "bun:test";

// ============================================================================
// Type Imports - Validates type definitions compile correctly
// ============================================================================
import type {
    LayerNode,
    ElementInfo,
    MouseEventInfo,
    KeyboardEventInfo,
    PreloadMethods,
    ParentMethods,
    ConnectionState,
    StyleChange,
} from '@/types/preload';

// Module Imports
import * as domModule from '@/lib/preload/dom';
import * as stylesModule from '@/lib/preload/styles';
import * as eventsModule from '@/lib/preload/events';
import * as preloadIndex from '@/lib/preload/index';

describe("Week 1: Visual Editor Preload Script Foundation", () => {

    // ============================================================================
    // Test 1: Type Definitions Exist (src/types/preload.ts)
    // ============================================================================
    describe("Type Definitions (src/types/preload.ts)", () => {
        it('LayerNode type is defined', () => {
            const node: LayerNode = {
                oid: 'test-oid',
                domId: 'deverse-1',
                tagName: 'div',
                className: 'container',
                textContent: 'Hello',
                isVisible: true,
                isComponent: false,
                rect: { x: 0, y: 0, width: 100, height: 100, top: 0, right: 100, bottom: 100, left: 0 },
                children: [],
                parent: null,
            };
            expect(node.oid).toBe('test-oid');
            expect(node.tagName).toBe('div');
        });

        it('ElementInfo type is defined', () => {
            const info: ElementInfo = {
                oid: 'test-oid',
                tagName: 'button',
                className: 'btn',
                computedStyles: { display: 'block', color: 'red' },
                rect: { x: 0, y: 0, width: 50, height: 30, top: 0, right: 50, bottom: 30, left: 0 },
            };
            expect(info.tagName).toBe('button');
            expect(info.computedStyles.color).toBe('red');
        });

        it('MouseEventInfo type is defined', () => {
            const event: MouseEventInfo = {
                x: 100,
                y: 200,
                ctrlKey: false,
                shiftKey: true,
                altKey: false,
                metaKey: false,
            };
            expect(event.x).toBe(100);
            expect(event.shiftKey).toBe(true);
        });

        it('KeyboardEventInfo type is defined', () => {
            const event: KeyboardEventInfo = {
                key: 'Enter',
                code: 'Enter',
                ctrlKey: true,
                shiftKey: false,
                altKey: false,
                metaKey: false,
            };
            expect(event.key).toBe('Enter');
            expect(event.ctrlKey).toBe(true);
        });

        it('PreloadMethods interface has index signature for Penpal', () => {
            const methods: PreloadMethods = {
                processDom: async () => [],
                getElementByOid: async () => null,
                updateStyle: async () => { },
                getComputedStyles: async () => ({}),
                clearStyles: async () => { },
                updateAttribute: async () => { },
                highlightElement: async () => { },
                clearHighlight: async () => { },
                scrollToElement: async () => { },
                getSelection: async () => null,
                updateTextContent: async () => true,
                batchUpdateStyles: async () => { },
                updateMultipleStyles: async () => { },
                softDeleteElement: async () => true,
                restoreDeletedElement: async () => true,
                setInteractMode: async () => { },
            };
            expect(typeof methods.processDom).toBe('function');
        });

        it('ParentMethods interface has index signature for Penpal', () => {
            // Updated to match current interface which likely has more methods now
            const methods: ParentMethods = {
                onDomProcessed: () => { },
                onElementClicked: () => { },
                onElementHovered: () => { },
                onWindowResized: () => { },
                onDomMutated: () => { },
                onElementDoubleClicked: () => { },
                onKeyboardShortcut: () => { },
                onPreloadReady: () => { },
                onDragStart: () => { },
                onDragMove: () => { },
                onDragEnd: () => { },
                onTextEditStart: () => { },
                onWheel: () => { },
                onTextChanged: () => { }, // New: inline text editing callback
                onElementRectUpdated: () => { }, // New: real-time rect updates
                onPreviewError: () => { }, // Preview error handler
            };
            expect(typeof methods.onDomProcessed).toBe('function');
        });

        it('ConnectionState type is valid', () => {
            const states: ConnectionState[] = ['disconnected', 'connecting', 'connected', 'error'];
            expect(states.length).toBe(4);
        });

        it('StyleChange type is defined', () => {
            const change: StyleChange = {
                oid: 'test-oid',
                property: 'backgroundColor',
                value: '#ff0000',
                previousValue: '#ffffff',
            };
            expect(change.property).toBe('backgroundColor');
        });
    });

    // ============================================================================
    // Test 2: DOM Module Structure (src/lib/preload/dom.ts)
    // ============================================================================
    describe("DOM Module (src/lib/preload/dom.ts)", () => {
        it('DOM module exports processDom function', () => {
            expect(typeof domModule.processDom).toBe('function');
        });

        it('DOM module exports getElementByOid function', () => {
            expect(typeof domModule.getElementByOid).toBe('function');
        });

        it('DOM module exports getElementByDomId function', () => {
            expect(typeof domModule.getElementByDomId).toBe('function');
        });

        it('DOM module exports getOrAssignDomId function', () => {
            expect(typeof domModule.getOrAssignDomId).toBe('function');
        });

        it('DOM module exports getAllOidElements function', () => {
            expect(typeof domModule.getAllOidElements).toBe('function');
        });

        it('DOM module exports hasOid function', () => {
            expect(typeof domModule.hasOid).toBe('function');
        });

        it('DOM module exports getOid function', () => {
            expect(typeof domModule.getOid).toBe('function');
        });

        it('DOM module exports resetDomIdCounter function', () => {
            expect(typeof domModule.resetDomIdCounter).toBe('function');
        });
    });

    // ============================================================================
    // Test 3: Styles Module Structure (src/lib/preload/styles.ts)
    // ============================================================================
    describe("Styles Module (src/lib/preload/styles.ts)", () => {
        it('Styles module exports getStylesheet function', () => {
            expect(typeof stylesModule.getStylesheet).toBe('function');
        });

        it('Styles module exports updateStyle function', () => {
            expect(typeof stylesModule.updateStyle).toBe('function');
        });

        it('Styles module exports setStyles function', () => {
            expect(typeof stylesModule.setStyles).toBe('function');
        });

        it('Styles module exports clearStyles function', () => {
            expect(typeof stylesModule.clearStyles).toBe('function');
        });

        it('Styles module exports clearStyleProperty function', () => {
            expect(typeof stylesModule.clearStyleProperty).toBe('function');
        });

        it('Styles module exports clearAllStyles function', () => {
            expect(typeof stylesModule.clearAllStyles).toBe('function');
        });

        it('Styles module exports getEditorStyles function', () => {
            expect(typeof stylesModule.getEditorStyles).toBe('function');
        });

        it('Styles module exports getComputedStyles function', () => {
            expect(typeof stylesModule.getComputedStyles).toBe('function');
        });

        it('Styles module exports getAllComputedStyles function', () => {
            expect(typeof stylesModule.getAllComputedStyles).toBe('function');
        });

        it('Styles module exports getStyledElementCount function', () => {
            expect(typeof stylesModule.getStyledElementCount).toBe('function');
        });

        it('Styles module exports hasEditorStyles function', () => {
            expect(typeof stylesModule.hasEditorStyles).toBe('function');
        });

        it('Styles module exports removeStylesheet function', () => {
            expect(typeof stylesModule.removeStylesheet).toBe('function');
        });
    });

    // ============================================================================
    // Test 4: Events Module Structure (src/lib/preload/events.ts)
    // ============================================================================
    describe("Events Module (src/lib/preload/events.ts)", () => {
        it('Events module exports setupEventListeners function', () => {
            expect(typeof eventsModule.setupEventListeners).toBe('function');
        });

        it('Events module exports cleanupEventListeners function', () => {
            expect(typeof eventsModule.cleanupEventListeners).toBe('function');
        });

        it('Events module exports getParentMethods function', () => {
            expect(typeof eventsModule.getParentMethods).toBe('function');
        });
    });

    // ============================================================================
    // Test 5: Main Entry Module Structure (src/lib/preload/index.ts)
    // ============================================================================
    describe("Main Entry (src/lib/preload/index.ts)", () => {
        it('Index module exports parentMethods', () => {
            expect(preloadIndex).toHaveProperty('parentMethods');
        });

        it('Index module exports isInitialized', () => {
            expect(preloadIndex).toHaveProperty('isInitialized');
        });

        it('Index module exports cleanup function', () => {
            expect(typeof preloadIndex.cleanup).toBe('function');
        });
    });

    // ============================================================================
    // Test 6: Package Dependencies
    // ============================================================================
    describe("Package Dependencies", () => {
        it('Penpal package is importable', () => {
            expect(() => require('penpal')).not.toThrow();
        });

        it('@babel/parser is installed', () => {
            expect(() => require('@babel/parser')).not.toThrow();
        });

        it('@babel/traverse is installed', () => {
            expect(() => require('@babel/traverse')).not.toThrow();
        });

        it('@babel/generator is installed', () => {
            expect(() => require('@babel/generator')).not.toThrow();
        });

        it('@babel/types is installed', () => {
            expect(() => require('@babel/types')).not.toThrow();
        });

        it('esbuild is installed', () => {
            expect(() => require('esbuild')).not.toThrow();
        });
    });
});
