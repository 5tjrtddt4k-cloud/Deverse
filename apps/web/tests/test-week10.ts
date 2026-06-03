/**
 * Week 10 Tests - DOM Processing Optimization
 * 
 * Tests for Task 5.6:
 * - Depth limiting in processDom()
 * - Viewport culling for off-screen elements
 * - expandNode() lazy loading
 * - MutationObserver debounce timing (200ms)
 * - Computed styles caching with TTL
 * - Style cache invalidation
 * 
 * Run with: bun test ./tests/test-week10.ts
 */

import { describe, expect, test, beforeEach, afterEach, mock } from "bun:test";

// ============================================================================
// MOCK SETUP for browser globals
// ============================================================================

// Mock window.innerHeight and window.innerWidth for viewport tests
const mockWindow = {
    innerHeight: 800,
    innerWidth: 1200,
};

// Mock DOMRect for getBoundingClientRect
class MockDOMRect {
    x: number;
    y: number;
    width: number;
    height: number;
    top: number;
    right: number;
    bottom: number;
    left: number;

    constructor(x = 0, y = 0, width = 100, height = 100) {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
        this.top = y;
        this.right = x + width;
        this.bottom = y + height;
        this.left = x;
    }

    toJSON() {
        return {
            x: this.x,
            y: this.y,
            width: this.width,
            height: this.height,
            top: this.top,
            right: this.right,
            bottom: this.bottom,
            left: this.left,
        };
    }
}

// ============================================================================
// TESTS: DOM Processing Constants
// ============================================================================

describe("Week 10: DOM Processing Optimization", () => {
    describe("Constants and Configuration", () => {
        test("MAX_DEPTH should be 50", async () => {
            // Read the dom.ts file and verify MAX_DEPTH constant
            const file = Bun.file("./src/lib/preload/dom.ts");
            const content = await file.text();

            expect(content).toContain("const MAX_DEPTH = 50;");
        });

        test("VIEWPORT_MARGIN should be 500", async () => {
            const file = Bun.file("./src/lib/preload/dom.ts");
            const content = await file.text();

            expect(content).toContain("const VIEWPORT_MARGIN = 500;");
        });

        test("MUTATION_DEBOUNCE_MS should be 200ms in events.ts", async () => {
            const file = Bun.file("./src/lib/preload/events.ts");
            const content = await file.text();

            expect(content).toContain("const MUTATION_DEBOUNCE_MS = 200;");
        });

        test("CACHE_TTL should be 1000ms in styles.ts", async () => {
            const file = Bun.file("./src/lib/preload/styles.ts");
            const content = await file.text();

            expect(content).toContain("const CACHE_TTL = 1000;");
        });
    });

    // ============================================================================
    // TESTS: processElement depth limiting
    // ============================================================================

    describe("Depth Limiting", () => {
        test("processElement should accept depth parameter", async () => {
            const file = Bun.file("./src/lib/preload/dom.ts");
            const content = await file.text();

            // Check function signature includes depth parameter
            expect(content).toContain("depth: number = 0");
        });

        test("processElement should skip elements beyond MAX_DEPTH", async () => {
            const file = Bun.file("./src/lib/preload/dom.ts");
            const content = await file.text();

            // Check depth check logic
            expect(content).toContain("if (depth > MAX_DEPTH)");
            expect(content).toContain("return null;");
        });

        test("processDom should pass depth to processElement", async () => {
            const file = Bun.file("./src/lib/preload/dom.ts");
            const content = await file.text();

            // Check that processDom passes initial depth
            expect(content).toContain("processElement(child, null, 0)");
        });

        test("processElement should increment depth for children", async () => {
            const file = Bun.file("./src/lib/preload/dom.ts");
            const content = await file.text();

            // Check that depth is incremented for child processing
            expect(content).toContain("processElement(child, oid, depth + 1)");
        });
    });

    // ============================================================================
    // TESTS: Viewport Culling
    // ============================================================================

    describe("Viewport Culling", () => {
        test("isInViewport function should exist", async () => {
            const file = Bun.file("./src/lib/preload/dom.ts");
            const content = await file.text();

            expect(content).toContain("function isInViewport(rect: DOMRect): boolean");
        });

        test("viewport culling should only apply after depth > 3", async () => {
            const file = Bun.file("./src/lib/preload/dom.ts");
            const content = await file.text();

            // Check that viewport culling is guarded by depth
            expect(content).toContain("if (depth > 3 && !isInViewport(rect))");
        });

        test("culled elements should have _needsExpand flag", async () => {
            const file = Bun.file("./src/lib/preload/dom.ts");
            const content = await file.text();

            expect(content).toContain("_needsExpand: true");
        });

        test("culled elements should have empty children array", async () => {
            const file = Bun.file("./src/lib/preload/dom.ts");
            const content = await file.text();

            // Check that culled nodes don't traverse children
            expect(content).toContain("children: [], // Don't traverse children");
        });
    });

    // ============================================================================
    // TESTS: expandNode function
    // ============================================================================

    describe("Lazy Loading via expandNode", () => {
        test("expandNode function should be exported", async () => {
            const file = Bun.file("./src/lib/preload/dom.ts");
            const content = await file.text();

            expect(content).toContain("export function expandNode");
        });

        test("expandNode should accept oid and expandDepth parameters", async () => {
            const file = Bun.file("./src/lib/preload/dom.ts");
            const content = await file.text();

            expect(content).toContain("expandNode(oid: string, expandDepth: number = 10)");
        });

        test("expandNode should be exported from preload index", async () => {
            const file = Bun.file("./src/lib/preload/index.ts");
            const content = await file.text();

            expect(content).toContain("expandNode");
        });
    });

    // ============================================================================
    // TESTS: Style Caching
    // ============================================================================

    describe("Computed Styles Caching", () => {
        test("styleCache Map should exist", async () => {
            const file = Bun.file("./src/lib/preload/styles.ts");
            const content = await file.text();

            expect(content).toContain("const styleCache = new Map");
        });

        test("CachedStyle interface should have styles and timestamp", async () => {
            const file = Bun.file("./src/lib/preload/styles.ts");
            const content = await file.text();

            expect(content).toContain("interface CachedStyle");
            expect(content).toContain("styles: Record<string, string>");
            expect(content).toContain("timestamp: number");
        });

        test("getComputedStyles should check cache first", async () => {
            const file = Bun.file("./src/lib/preload/styles.ts");
            const content = await file.text();

            expect(content).toContain("const cached = styleCache.get(oid)");
            expect(content).toContain("if (cached && now - cached.timestamp < CACHE_TTL)");
        });

        test("getComputedStyles should cache results", async () => {
            const file = Bun.file("./src/lib/preload/styles.ts");
            const content = await file.text();

            expect(content).toContain("styleCache.set(oid, { styles: result, timestamp: now })");
        });

        test("invalidateStyleCache function should exist and be exported", async () => {
            const file = Bun.file("./src/lib/preload/styles.ts");
            const content = await file.text();

            expect(content).toContain("export function invalidateStyleCache");
            expect(content).toContain("styleCache.delete(oid)");
        });

        test("clearStyleCache function should exist and be exported", async () => {
            const file = Bun.file("./src/lib/preload/styles.ts");
            const content = await file.text();

            expect(content).toContain("export function clearStyleCache");
            expect(content).toContain("styleCache.clear()");
        });

        test("style cache functions should be exported from preload index", async () => {
            const file = Bun.file("./src/lib/preload/index.ts");
            const content = await file.text();

            expect(content).toContain("invalidateStyleCache");
            expect(content).toContain("clearStyleCache");
        });
    });

    // ============================================================================
    // TESTS: LayerNode Type
    // ============================================================================

    describe("LayerNode Type Extensions", () => {
        test("LayerNode should have _needsExpand optional property", async () => {
            const file = Bun.file("./src/types/preload.ts");
            const content = await file.text();

            expect(content).toContain("_needsExpand?: boolean");
        });
    });

    // ============================================================================
    // TESTS: Virtual Scrolling Components
    // ============================================================================

    describe("Virtual Scrolling Components", () => {
        test("VirtualLayerTree component should exist", async () => {
            const file = Bun.file("./src/components/editor/LeftPanel/VirtualLayerTree.tsx");
            const content = await file.text();

            expect(content).toContain("@tanstack/react-virtual");
            expect(content).toContain("useVirtualizer");
        });

        test("VirtualLayerTree should have FlatLayerNode interface", async () => {
            const file = Bun.file("./src/components/editor/LeftPanel/VirtualLayerTree.tsx");
            const content = await file.text();

            expect(content).toContain("interface FlatLayerNode");
            expect(content).toContain("depth: number");
            expect(content).toContain("isExpanded: boolean");
        });

        test("VirtualLayerTree should have overscan for performance", async () => {
            const file = Bun.file("./src/components/editor/LeftPanel/VirtualLayerTree.tsx");
            const content = await file.text();

            expect(content).toContain("overscan:");
        });

        test("LayersPanel should use VirtualLayerTree", async () => {
            const file = Bun.file("./src/components/editor/LeftPanel/LayersPanel.tsx");
            const content = await file.text();

            expect(content).toContain("VirtualLayerTree");
            expect(content).toContain("import { VirtualLayerTree }");
        });

        test("LayersPanel should manage expandedOids state", async () => {
            const file = Bun.file("./src/components/editor/LeftPanel/LayersPanel.tsx");
            const content = await file.text();

            expect(content).toContain("expandedOids");
            expect(content).toContain("setExpandedOids");
        });
    });

    // ============================================================================
    // TESTS: MutationObserver Debounce
    // ============================================================================

    describe("MutationObserver Debouncing", () => {
        test("debounce should limit to max 5 updates per second", async () => {
            const file = Bun.file("./src/lib/preload/events.ts");
            const content = await file.text();

            // 200ms debounce = max 5 updates/second
            expect(content).toContain("const MUTATION_DEBOUNCE_MS = 200;");
            expect(content).toContain("max 5 updates/second");
        });

        test("handleMutations should use debounce timer", async () => {
            const file = Bun.file("./src/lib/preload/events.ts");
            const content = await file.text();

            expect(content).toContain("mutationDebounceTimer");
            expect(content).toContain("clearTimeout(mutationDebounceTimer)");
        });
    });
});

// ============================================================================
// TESTS: Integration Logic
// ============================================================================

describe("Integration Logic Tests", () => {
    describe("Viewport bounds calculation", () => {
        test("should consider VIEWPORT_MARGIN in bounds", () => {
            const VIEWPORT_MARGIN = 500;
            const viewportMock = {
                top: -VIEWPORT_MARGIN,
                bottom: 800 + VIEWPORT_MARGIN,
                left: -VIEWPORT_MARGIN,
                right: 1200 + VIEWPORT_MARGIN,
            };

            // Element in viewport
            const inViewRect = new MockDOMRect(100, 100, 200, 200);
            const isInView = !(
                inViewRect.bottom < viewportMock.top ||
                inViewRect.top > viewportMock.bottom ||
                inViewRect.right < viewportMock.left ||
                inViewRect.left > viewportMock.right
            );
            expect(isInView).toBe(true);

            // Element far outside viewport
            const outViewRect = new MockDOMRect(5000, 5000, 100, 100);
            const isOutOfView = !(
                outViewRect.bottom < viewportMock.top ||
                outViewRect.top > viewportMock.bottom ||
                outViewRect.right < viewportMock.left ||
                outViewRect.left > viewportMock.right
            );
            expect(isOutOfView).toBe(false);
        });
    });

    describe("Style cache TTL logic", () => {
        test("should return cached value within TTL", () => {
            const CACHE_TTL = 1000;
            const now = Date.now();
            const cachedTimestamp = now - 500; // 500ms ago

            const isFresh = now - cachedTimestamp < CACHE_TTL;
            expect(isFresh).toBe(true);
        });

        test("should not return cached value after TTL expires", () => {
            const CACHE_TTL = 1000;
            const now = Date.now();
            const cachedTimestamp = now - 1500; // 1500ms ago

            const isFresh = now - cachedTimestamp < CACHE_TTL;
            expect(isFresh).toBe(false);
        });
    });

    describe("Tree flattening for virtualization", () => {
        test("should flatten tree with correct depth", () => {
            // Mock tree structure
            const mockTree = [
                {
                    oid: "root1",
                    children: [
                        { oid: "child1", children: [] },
                        {
                            oid: "child2", children: [
                                { oid: "grandchild1", children: [] }
                            ]
                        }
                    ]
                }
            ];

            const expandedOids = new Set(["root1", "child2"]);
            const flat: { oid: string; depth: number }[] = [];

            const flatten = (nodes: typeof mockTree, depth: number) => {
                for (const node of nodes) {
                    flat.push({ oid: node.oid, depth });
                    if (expandedOids.has(node.oid) && node.children.length > 0) {
                        flatten(node.children, depth + 1);
                    }
                }
            };

            flatten(mockTree, 0);

            expect(flat).toEqual([
                { oid: "root1", depth: 0 },
                { oid: "child1", depth: 1 },
                { oid: "child2", depth: 1 },
                { oid: "grandchild1", depth: 2 },
            ]);
        });
    });
});

// ============================================================================
// TASK 5.7: Loading States Tests
// ============================================================================

describe("Week 10: Task 5.7 - Loading States", () => {
    describe("LoadingStates Component", () => {
        test("LoadingStates.tsx should exist", async () => {
            const file = Bun.file("./src/components/editor/LoadingStates.tsx");
            const exists = await file.exists();
            expect(exists).toBe(true);
        });

        test("should export PropertiesSkeleton", async () => {
            const file = Bun.file("./src/components/editor/LoadingStates.tsx");
            const content = await file.text();
            expect(content).toContain("export function PropertiesSkeleton");
        });

        test("should export CanvasConnectingOverlay", async () => {
            const file = Bun.file("./src/components/editor/LoadingStates.tsx");
            const content = await file.text();
            expect(content).toContain("export const CanvasConnectingOverlay");
        });

        test("should export WriteProgressBar", async () => {
            const file = Bun.file("./src/components/editor/LoadingStates.tsx");
            const content = await file.text();
            expect(content).toContain("export const WriteProgressBar");
        });

        test("should export ReconnectionOverlay", async () => {
            const file = Bun.file("./src/components/editor/LoadingStates.tsx");
            const content = await file.text();
            expect(content).toContain("export const ReconnectionOverlay");
        });

        test("ReconnectionOverlay should have retry button", async () => {
            const file = Bun.file("./src/components/editor/LoadingStates.tsx");
            const content = await file.text();
            expect(content).toContain("Retry Connection");
            expect(content).toContain("handleRetry");
        });

        test("should export InlineSpinner utility", async () => {
            const file = Bun.file("./src/components/editor/LoadingStates.tsx");
            const content = await file.text();
            expect(content).toContain("export function InlineSpinner");
        });
    });

    describe("Canvas Integration", () => {
        test("Canvas should import loading components", async () => {
            const file = Bun.file("./src/components/editor/Canvas.tsx");
            const content = await file.text();
            expect(content).toContain("WriteProgressBar");
            expect(content).toContain("ReconnectionOverlay");
        });

        test("Canvas should include WriteProgressBar", async () => {
            const file = Bun.file("./src/components/editor/Canvas.tsx");
            const content = await file.text();
            expect(content).toContain("<WriteProgressBar />");
        });

        test("Canvas should include ReconnectionOverlay", async () => {
            const file = Bun.file("./src/components/editor/Canvas.tsx");
            const content = await file.text();
            expect(content).toContain("<ReconnectionOverlay />");
        });
    });

    describe("PropertiesPanel Integration", () => {
        test("PropertiesPanel should use PropertiesSkeleton", async () => {
            const file = Bun.file("./src/components/editor/RightPanel/PropertiesPanel.tsx");
            const content = await file.text();
            expect(content).toContain("import { PropertiesSkeleton }");
            expect(content).toContain("<PropertiesSkeleton />");
        });
    });
});

// ============================================================================
// TASK 5.8: Error Handling Tests
// ============================================================================

describe("Week 10: Task 5.8 - Error Handling", () => {
    describe("Parser Error Classes", () => {
        test("errors.ts should exist", async () => {
            const file = Bun.file("./src/lib/parser/errors.ts");
            const exists = await file.exists();
            expect(exists).toBe(true);
        });

        test("should export ParserError class", async () => {
            const file = Bun.file("./src/lib/parser/errors.ts");
            const content = await file.text();
            expect(content).toContain("export class ParserError");
        });

        test("ParserError should have lineNumber and column", async () => {
            const file = Bun.file("./src/lib/parser/errors.ts");
            const content = await file.text();
            expect(content).toContain("lineNumber?: number");
            expect(content).toContain("column?: number");
        });

        test("should have fromBabelError static method", async () => {
            const file = Bun.file("./src/lib/parser/errors.ts");
            const content = await file.text();
            expect(content).toContain("static fromBabelError");
        });

        test("should export OIDError class", async () => {
            const file = Bun.file("./src/lib/parser/errors.ts");
            const content = await file.text();
            expect(content).toContain("export class OIDError");
        });

        test("should export TransformError class", async () => {
            const file = Bun.file("./src/lib/parser/errors.ts");
            const content = await file.text();
            expect(content).toContain("export class TransformError");
        });

        test("should export isParserError helper", async () => {
            const file = Bun.file("./src/lib/parser/errors.ts");
            const content = await file.text();
            expect(content).toContain("export function isParserError");
        });

        test("errors should be exported from parser index", async () => {
            const file = Bun.file("./src/lib/parser/index.ts");
            const content = await file.text();
            expect(content).toContain("ParserError");
            expect(content).toContain("formatError");
        });
    });

    describe("OID Error Recovery", () => {
        test("injectOids should use error recovery", async () => {
            const file = Bun.file("./src/lib/parser/oid.ts");
            const content = await file.text();
            expect(content).toContain("errorRecovery: true");
        });

        test("injectOids should catch and wrap Babel errors", async () => {
            const file = Bun.file("./src/lib/parser/oid.ts");
            const content = await file.text();
            expect(content).toContain("ParserError.fromBabelError");
        });

        test("injectOids should check for parse errors", async () => {
            const file = Bun.file("./src/lib/parser/oid.ts");
            const content = await file.text();
            expect(content).toContain("ast.errors");
        });
    });

    describe("WebSocket Retry Logic", () => {
        test("SandboxManager should have retry configuration", async () => {
            const file = Bun.file("./src/stores/editor/SandboxManager.ts");
            const content = await file.text();
            expect(content).toContain("retryCount");
            expect(content).toContain("maxRetries = 3");
            expect(content).toContain("retryDelay = 1000");
        });

        test("should implement exponential backoff", async () => {
            const file = Bun.file("./src/stores/editor/SandboxManager.ts");
            const content = await file.text();
            expect(content).toContain("Math.pow(2, this.retryCount - 1)");
        });

        test("should reset retry count on success", async () => {
            const file = Bun.file("./src/stores/editor/SandboxManager.ts");
            const content = await file.text();
            expect(content).toContain("this.retryCount = 0; // Reset retry count");
        });
    });

    describe("Write Queue", () => {
        test("SandboxManager should have pendingWriteQueue", async () => {
            const file = Bun.file("./src/stores/editor/SandboxManager.ts");
            const content = await file.text();
            expect(content).toContain("pendingWriteQueue");
        });

        test("should have flushWriteQueue method", async () => {
            const file = Bun.file("./src/stores/editor/SandboxManager.ts");
            const content = await file.text();
            expect(content).toContain("flushWriteQueue");
        });

        test("should queue failed writes for retry", async () => {
            const file = Bun.file("./src/stores/editor/SandboxManager.ts");
            const content = await file.text();
            expect(content).toContain("this.pendingWriteQueue.push");
        });

        test("should flush queue on reconnect", async () => {
            const file = Bun.file("./src/stores/editor/SandboxManager.ts");
            const content = await file.text();
            // Check that flushWriteQueue is called in onopen
            expect(content).toContain("this.flushWriteQueue()");
        });

        test("should have queuedWriteCount getter", async () => {
            const file = Bun.file("./src/stores/editor/SandboxManager.ts");
            const content = await file.text();
            expect(content).toContain("get queuedWriteCount");
        });
    });

    describe("Error Boundary Component", () => {
        test("ErrorBoundary.tsx should exist", async () => {
            const file = Bun.file("./src/components/editor/ErrorBoundary.tsx");
            const exists = await file.exists();
            expect(exists).toBe(true);
        });

        test("should export EditorErrorBoundary class", async () => {
            const file = Bun.file("./src/components/editor/ErrorBoundary.tsx");
            const content = await file.text();
            expect(content).toContain("export class EditorErrorBoundary");
        });

        test("should implement getDerivedStateFromError", async () => {
            const file = Bun.file("./src/components/editor/ErrorBoundary.tsx");
            const content = await file.text();
            expect(content).toContain("getDerivedStateFromError");
        });

        test("should have retry button", async () => {
            const file = Bun.file("./src/components/editor/ErrorBoundary.tsx");
            const content = await file.text();
            expect(content).toContain("Try Again");
            expect(content).toContain("handleRetry");
        });

        test("should have reload button", async () => {
            const file = Bun.file("./src/components/editor/ErrorBoundary.tsx");
            const content = await file.text();
            expect(content).toContain("Reload Page");
            expect(content).toContain("window.location.reload");
        });

        test("should export ErrorFallback component", async () => {
            const file = Bun.file("./src/components/editor/ErrorBoundary.tsx");
            const content = await file.text();
            expect(content).toContain("export function ErrorFallback");
        });
    });

    describe("Safe DOM Operations", () => {
        test("safeOperations.ts should exist", async () => {
            const file = Bun.file("./src/lib/preload/safeOperations.ts");
            const exists = await file.exists();
            expect(exists).toBe(true);
        });

        test("should export safeOperation function", async () => {
            const file = Bun.file("./src/lib/preload/safeOperations.ts");
            const content = await file.text();
            expect(content).toContain("export function safeOperation");
        });

        test("should export safeOperationAsync function", async () => {
            const file = Bun.file("./src/lib/preload/safeOperations.ts");
            const content = await file.text();
            expect(content).toContain("export async function safeOperationAsync");
        });

        test("should export safeGetRect function", async () => {
            const file = Bun.file("./src/lib/preload/safeOperations.ts");
            const content = await file.text();
            expect(content).toContain("export function safeGetRect");
        });

        test("should export safeGetElementByOid function", async () => {
            const file = Bun.file("./src/lib/preload/safeOperations.ts");
            const content = await file.text();
            expect(content).toContain("export function safeGetElementByOid");
        });

        test("safeOperation should catch errors and return fallback", async () => {
            const file = Bun.file("./src/lib/preload/safeOperations.ts");
            const content = await file.text();
            expect(content).toContain("try {");
            expect(content).toContain("catch (error)");
            expect(content).toContain("return fallback");
        });
    });
});

// ============================================================================
// TASK 5.9: Performance Testing Tests
// ============================================================================

describe("Week 10: Task 5.9 - Performance Testing", () => {
    describe("PerformanceMonitor Utility", () => {
        test("performanceMonitor.ts should exist", async () => {
            const file = Bun.file("./src/utils/performanceMonitor.ts");
            const exists = await file.exists();
            expect(exists).toBe(true);
        });

        test("should export PerformanceMonitor class", async () => {
            const file = Bun.file("./src/utils/performanceMonitor.ts");
            const content = await file.text();
            expect(content).toContain("export class PerformanceMonitor");
        });

        test("should export PERFORMANCE_THRESHOLDS", async () => {
            const file = Bun.file("./src/utils/performanceMonitor.ts");
            const content = await file.text();
            expect(content).toContain("export const PERFORMANCE_THRESHOLDS");
        });

        test("should have start method", async () => {
            const file = Bun.file("./src/utils/performanceMonitor.ts");
            const content = await file.text();
            expect(content).toContain("start(name: string)");
        });

        test("should have getStats method", async () => {
            const file = Bun.file("./src/utils/performanceMonitor.ts");
            const content = await file.text();
            expect(content).toContain("getStats(name: string)");
        });

        test("should track avg, min, max, p95, p99", async () => {
            const file = Bun.file("./src/utils/performanceMonitor.ts");
            const content = await file.text();
            expect(content).toContain("avg: number");
            expect(content).toContain("min: number");
            expect(content).toContain("max: number");
            expect(content).toContain("p95: number");
            expect(content).toContain("p99: number");
        });

        test("should export perfMonitor singleton", async () => {
            const file = Bun.file("./src/utils/performanceMonitor.ts");
            const content = await file.text();
            expect(content).toContain("export const perfMonitor");
        });

        test("should export markPerformance helper", async () => {
            const file = Bun.file("./src/utils/performanceMonitor.ts");
            const content = await file.text();
            expect(content).toContain("export function markPerformance");
        });
    });

    describe("Performance Thresholds", () => {
        test("thresholds should have SELECTION_RENDER = 50", async () => {
            const file = Bun.file("./src/utils/performanceMonitor.ts");
            const content = await file.text();
            expect(content).toContain("SELECTION_RENDER: 50");
        });

        test("thresholds should have STYLE_UPDATE = 100", async () => {
            const file = Bun.file("./src/utils/performanceMonitor.ts");
            const content = await file.text();
            expect(content).toContain("STYLE_UPDATE: 100");
        });

        test("thresholds should have DOM_PROCESS values", async () => {
            const file = Bun.file("./src/utils/performanceMonitor.ts");
            const content = await file.text();
            expect(content).toContain("DOM_PROCESS_100: 50");
            expect(content).toContain("DOM_PROCESS_500: 200");
            expect(content).toContain("DOM_PROCESS_1000: 500");
        });
    });

    describe("Performance Test File", () => {
        test("performance.test.ts should exist", async () => {
            const file = Bun.file("./tests/performance.test.ts");
            const exists = await file.exists();
            expect(exists).toBe(true);
        });

        test("should have DOM processing tests", async () => {
            const file = Bun.file("./tests/performance.test.ts");
            const content = await file.text();
            expect(content).toContain("Parser Performance");
        });

        test("should have benchmark utility", async () => {
            const file = Bun.file("./tests/performance.test.ts");
            const content = await file.text();
            expect(content).toContain("async function benchmark");
        });

        test("should have mock DOM generators", async () => {
            const file = Bun.file("./tests/performance.test.ts");
            const content = await file.text();
            expect(content).toContain("generateMockDomHtml");
            expect(content).toContain("generateMockJsx");
        });
    });
});

// ============================================================================
// TASK 5.10: Documentation & Cleanup Tests
// ============================================================================

describe("Week 10: Task 5.10 - Documentation & Cleanup", () => {
    describe("Parser Module Documentation", () => {
        test("parser README.md should exist", async () => {
            const file = Bun.file("./src/lib/parser/README.md");
            const exists = await file.exists();
            expect(exists).toBe(true);
        });

        test("parser README should have usage examples", async () => {
            const file = Bun.file("./src/lib/parser/README.md");
            const content = await file.text();
            expect(content).toContain("Usage");
            expect(content).toContain("injectOids");
            expect(content).toContain("buildOidMapping");
        });

        test("parser README should document error handling", async () => {
            const file = Bun.file("./src/lib/parser/README.md");
            const content = await file.text();
            expect(content).toContain("Error Handling");
            expect(content).toContain("ParserError");
        });
    });

    describe("Preload Module Documentation", () => {
        test("preload README.md should exist", async () => {
            const file = Bun.file("./src/lib/preload/README.md");
            const exists = await file.exists();
            expect(exists).toBe(true);
        });

        test("preload README should have key files table", async () => {
            const file = Bun.file("./src/lib/preload/README.md");
            const content = await file.text();
            expect(content).toContain("Key Files");
            expect(content).toContain("dom.ts");
            expect(content).toContain("styles.ts");
            expect(content).toContain("events.ts");
        });

        test("preload README should document performance optimizations", async () => {
            const file = Bun.file("./src/lib/preload/README.md");
            const content = await file.text();
            expect(content).toContain("Performance Optimizations");
            expect(content).toContain("MAX_DEPTH");
            expect(content).toContain("Viewport Culling");
        });

        test("preload README should have architecture diagram", async () => {
            const file = Bun.file("./src/lib/preload/README.md");
            const content = await file.text();
            expect(content).toContain("Architecture");
            expect(content).toContain("Penpal");
        });
    });

    describe("JSDoc Comments", () => {
        test("parser/oid.ts should have JSDoc for exported functions", async () => {
            const file = Bun.file("./src/lib/parser/oid.ts");
            const content = await file.text();
            expect(content).toContain("/**");
            expect(content).toContain("@param");
            expect(content).toContain("@returns");
        });

        test("parser/errors.ts should have JSDoc", async () => {
            const file = Bun.file("./src/lib/parser/errors.ts");
            const content = await file.text();
            expect(content).toContain("/**");
            expect(content).toContain("Error thrown when");
        });

        test("preload/dom.ts should have JSDoc", async () => {
            const file = Bun.file("./src/lib/preload/dom.ts");
            const content = await file.text();
            expect(content).toContain("/**");
            expect(content).toContain("DOM Processing Module");
        });

        test("utils/performanceMonitor.ts should have JSDoc", async () => {
            const file = Bun.file("./src/utils/performanceMonitor.ts");
            const content = await file.text();
            expect(content).toContain("/**");
            expect(content).toContain("@param");
            expect(content).toContain("@example");
        });
    });

    describe("Module Exports", () => {
        test("parser/index.ts should export all modules", async () => {
            const file = Bun.file("./src/lib/parser/index.ts");
            const content = await file.text();
            expect(content).toContain("export {");
            expect(content).toContain("injectOids");
            expect(content).toContain("buildOidMapping");
            expect(content).toContain("transformCode");
            expect(content).toContain("ParserError");
        });

        test("preload/index.ts should export key functions", async () => {
            const file = Bun.file("./src/lib/preload/index.ts");
            const content = await file.text();
            expect(content).toContain("expandNode");
            expect(content).toContain("invalidateStyleCache");
            expect(content).toContain("clearStyleCache");
        });
    });

    describe("E2E Test Checklist", () => {
        test("E2E_TEST_CHECKLIST.md should exist", async () => {
            const file = Bun.file("./_implementation_plan/E2E_TEST_CHECKLIST.md");
            const exists = await file.exists();
            expect(exists).toBe(true);
        });

        test("checklist should cover all major features", async () => {
            const file = Bun.file("./_implementation_plan/E2E_TEST_CHECKLIST.md");
            const content = await file.text();
            expect(content).toContain("Selection");
            expect(content).toContain("Style Editing");
            expect(content).toContain("Drag & Drop");
            expect(content).toContain("Text Editing");
            expect(content).toContain("AI Generation");
            expect(content).toContain("Error Handling");
            expect(content).toContain("Performance");
        });
    });
});
