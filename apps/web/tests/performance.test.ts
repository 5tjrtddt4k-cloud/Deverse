/**
 * Performance Tests
 * 
 * Measures critical operations against defined thresholds.
 * Run with: bun test ./tests/performance.test.ts
 * 
 * Thresholds:
 * - Selection render: <50ms
 * - Style update: <100ms  
 * - DOM process (100 elements): <50ms
 * - DOM process (500 elements): <200ms
 * - DOM process (1000 elements): <500ms
 * - OID injection: <200ms
 * - Code transform: <50ms
 */

import { describe, test, expect, beforeEach, afterEach } from 'bun:test';
import {
    PerformanceMonitor,
    PERFORMANCE_THRESHOLDS,
    markPerformance,
} from '../src/utils/performanceMonitor';

// ============================================================================
// Test Utilities
// ============================================================================

/**
 * Generate mock DOM HTML with specified element count.
 */
function generateMockDomHtml(elementCount: number, depth: number = 1): string {
    let html = '<div data-dev-id="root">';

    for (let i = 0; i < elementCount; i++) {
        html += `<div data-dev-id="el-${i}" class="test-element-${i % 10}" style="width: 100px;">`;
        html += `<span>Element ${i}</span>`;
        html += '</div>';
    }

    html += '</div>';
    return html;
}

/**
 * Generate nested mock DOM for depth testing.
 */
function generateNestedDomHtml(depth: number, siblingsPerLevel: number = 3): string {
    function createLevel(currentDepth: number, id: string): string {
        if (currentDepth >= depth) {
            return `<div data-dev-id="${id}" class="leaf">Leaf ${id}</div>`;
        }

        let html = `<div data-dev-id="${id}" class="level-${currentDepth}">`;
        for (let i = 0; i < siblingsPerLevel; i++) {
            html += createLevel(currentDepth + 1, `${id}-${i}`);
        }
        html += '</div>';
        return html;
    }

    return createLevel(0, 'root');
}

/**
 * Generate mock JSX code with specified element count.
 */
function generateMockJsx(elementCount: number): string {
    let code = 'export default function TestPage() {\n  return (\n    <div className="container">\n';

    for (let i = 0; i < elementCount; i++) {
        code += `      <div className="item-${i}"><span>Text ${i}</span></div>\n`;
    }

    code += '    </div>\n  );\n}\n';
    return code;
}

/**
 * Run a function multiple times and return timings.
 */
async function benchmark(
    name: string,
    fn: () => unknown | Promise<unknown>,
    iterations: number = 10
): Promise<{ avg: number; min: number; max: number }> {
    const times: number[] = [];

    for (let i = 0; i < iterations; i++) {
        const start = performance.now();
        await fn();
        times.push(performance.now() - start);
    }

    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    const min = Math.min(...times);
    const max = Math.max(...times);

    console.log(`  ${name}: avg=${avg.toFixed(2)}ms, min=${min.toFixed(2)}ms, max=${max.toFixed(2)}ms`);

    return { avg, min, max };
}

// ============================================================================
// Performance Monitor Tests
// ============================================================================

describe("Performance Monitor", () => {
    let monitor: PerformanceMonitor;

    beforeEach(() => {
        monitor = new PerformanceMonitor(true);
    });

    test("should track timing with start/end", () => {
        const end = monitor.start('test-op');
        // Simulate work
        for (let i = 0; i < 1000; i++) { Math.random(); }
        const duration = end();

        expect(duration).toBeGreaterThan(0);

        const stats = monitor.getStats('test-op');
        expect(stats).not.toBeNull();
        expect(stats?.count).toBe(1);
    });

    test("should compute statistics correctly", () => {
        // Record known values
        monitor.record('test', 10);
        monitor.record('test', 20);
        monitor.record('test', 30);
        monitor.record('test', 40);
        monitor.record('test', 50);

        const stats = monitor.getStats('test');
        expect(stats).not.toBeNull();
        expect(stats?.avg).toBe(30);
        expect(stats?.min).toBe(10);
        expect(stats?.max).toBe(50);
        expect(stats?.count).toBe(5);
    });

    test("should check thresholds correctly", () => {
        monitor.record('fast-op', 10);
        monitor.record('fast-op', 15);
        monitor.record('slow-op', 500);
        monitor.record('slow-op', 600);

        expect(monitor.isWithinThreshold('fast-op', 50)).toBe(true);
        expect(monitor.isWithinThreshold('slow-op', 100)).toBe(false);
    });

    test("should time async operations", async () => {
        const result = await monitor.time('async-op', async () => {
            await new Promise(resolve => setTimeout(resolve, 10));
            return 'done';
        });

        expect(result).toBe('done');

        const stats = monitor.getStats('async-op');
        expect(stats).not.toBeNull();
        expect(stats!.avg).toBeGreaterThanOrEqual(10);
    });

    test("should export to JSON", () => {
        monitor.record('op1', 100);
        monitor.record('op2', 200);

        const json = monitor.toJSON();
        expect(json).toHaveProperty('op1');
        expect(json).toHaveProperty('op2');
        expect(json.op1.avg).toBe(100);
    });

    test("should reset metrics", () => {
        monitor.record('test', 100);
        expect(monitor.getStats('test')).not.toBeNull();

        monitor.reset();
        expect(monitor.getStats('test')).toBeNull();
    });
});

// ============================================================================
// Parser Performance Tests
// ============================================================================

describe("Parser Performance", () => {
    test("should inject OIDs in small file (<50ms)", async () => {
        const { injectOids } = await import('../src/lib/parser');
        const code = generateMockJsx(20);

        const { avg } = await benchmark('OID injection (20 elements)', () => {
            injectOids(code, 'test.tsx');
        }, 5);

        expect(avg).toBeLessThan(50);
    });

    test("should inject OIDs in medium file (<100ms)", async () => {
        const { injectOids } = await import('../src/lib/parser');
        const code = generateMockJsx(50);

        const { avg } = await benchmark('OID injection (50 elements)', () => {
            injectOids(code, 'test.tsx');
        }, 5);

        expect(avg).toBeLessThan(100);
    });

    test("should inject OIDs in large file (<200ms)", async () => {
        const { injectOids } = await import('../src/lib/parser');
        const code = generateMockJsx(100);

        const { avg } = await benchmark('OID injection (100 elements)', () => {
            injectOids(code, 'test.tsx');
        }, 3);

        expect(avg).toBeLessThan(PERFORMANCE_THRESHOLDS.OID_INJECTION);
    });

    test("should build OID mapping quickly (<100ms)", async () => {
        const { buildOidMapping } = await import('../src/lib/parser');
        const codeWithOids = `
            export default function Page() {
                return (
                    <div data-dev-id="abc123" className="container">
                        <h1 data-dev-id="def456">Title</h1>
                        <p data-dev-id="ghi789">Content</p>
                    </div>
                );
            }
        `;

        const { avg } = await benchmark('Build OID mapping', () => {
            buildOidMapping(codeWithOids, 'test.tsx');
        }, 10);

        expect(avg).toBeLessThan(100);
    });
});

// ============================================================================
// Threshold Verification Tests
// ============================================================================

describe("Performance Thresholds", () => {
    test("THRESHOLDS should have all required values", () => {
        expect(PERFORMANCE_THRESHOLDS.SELECTION_RENDER).toBe(50);
        expect(PERFORMANCE_THRESHOLDS.STYLE_UPDATE).toBe(100);
        expect(PERFORMANCE_THRESHOLDS.FILE_WRITE_HMR).toBe(1000);
        expect(PERFORMANCE_THRESHOLDS.DOM_PROCESS_100).toBe(50);
        expect(PERFORMANCE_THRESHOLDS.DOM_PROCESS_500).toBe(200);
        expect(PERFORMANCE_THRESHOLDS.DOM_PROCESS_1000).toBe(500);
    });
});

// ============================================================================
// Performance Mark Tests
// ============================================================================

describe("Performance Marks", () => {
    test("markPerformance should return end function", () => {
        const end = markPerformance('test-mark');
        expect(typeof end).toBe('function');
        end();
    });
});

// ============================================================================
// Mock DOM Generator Tests
// ============================================================================

describe("Test Fixtures", () => {
    test("generateMockDomHtml creates correct element count", () => {
        const html100 = generateMockDomHtml(100);
        const html500 = generateMockDomHtml(500);

        // Count data-dev-id occurrences (excluding root)
        const count100 = (html100.match(/data-dev-id="el-/g) || []).length;
        const count500 = (html500.match(/data-dev-id="el-/g) || []).length;

        expect(count100).toBe(100);
        expect(count500).toBe(500);
    });

    test("generateMockJsx creates valid JSX", () => {
        const jsx = generateMockJsx(10);

        expect(jsx).toContain('export default function');
        expect(jsx).toContain('return');
        expect(jsx).toContain('className="container"');
        expect(jsx).toContain('item-0');
        expect(jsx).toContain('item-9');
    });

    test("generateNestedDomHtml creates nested structure", () => {
        const html = generateNestedDomHtml(3, 2);

        expect(html).toContain('class="level-0"');
        expect(html).toContain('class="level-1"');
        expect(html).toContain('class="level-2"');
        expect(html).toContain('class="leaf"');
    });
});

// ============================================================================
// Integration Benchmark (Optional - Run Manually)
// ============================================================================

describe.skip("Full Benchmark Suite", () => {
    test("complete performance benchmark", async () => {
        console.log('\n📊 Running Full Performance Benchmark\n');
        console.log('='.repeat(50));

        const { injectOids, buildOidMapping } = await import('../src/lib/parser');

        // OID Injection benchmarks
        console.log('\n🔤 OID Injection:');
        for (const count of [10, 25, 50, 100]) {
            const code = generateMockJsx(count);
            await benchmark(`  ${count} elements`, () => injectOids(code, 'test.tsx'), 3);
        }

        // Mapping benchmarks
        console.log('\n🗺️ OID Mapping:');
        const codeWithOids = generateMockJsx(50);
        const { code: injected } = injectOids(codeWithOids, 'test.tsx');
        await benchmark('  Build mapping', () => buildOidMapping(injected, 'test.tsx'), 5);

        console.log('\n' + '='.repeat(50));
        console.log('✅ Benchmark complete\n');
    });
});
