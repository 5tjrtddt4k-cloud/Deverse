/**
 * Performance Monitor Utility
 * 
 * Provides tools for measuring and tracking performance metrics
 * throughout the editor. Used both for testing and ongoing monitoring
 * in development mode.
 * 
 * @module src/utils/performanceMonitor
 */

// ============================================================================
// Types
// ============================================================================

export interface PerformanceStats {
    avg: number;
    min: number;
    max: number;
    count: number;
    p95: number;
    p99: number;
}

export interface PerformanceThresholds {
    /** Max time for selection overlay render (ms) */
    SELECTION_RENDER: number;
    /** Max time for style visual update (ms) */
    STYLE_UPDATE: number;
    /** Max time from file write to HMR (ms) */
    FILE_WRITE_HMR: number;
    /** Max time to process 100 elements (ms) */
    DOM_PROCESS_100: number;
    /** Max time to process 500 elements (ms) */
    DOM_PROCESS_500: number;
    /** Max time to process 1000 elements (ms) */
    DOM_PROCESS_1000: number;
    /** Max time for OID injection (ms) */
    OID_INJECTION: number;
    /** Max time for code transform (ms) */
    CODE_TRANSFORM: number;
}

// ============================================================================
// Default Thresholds
// ============================================================================

export const PERFORMANCE_THRESHOLDS: PerformanceThresholds = {
    SELECTION_RENDER: 50,
    STYLE_UPDATE: 100,
    FILE_WRITE_HMR: 1000,
    DOM_PROCESS_100: 50,
    DOM_PROCESS_500: 200,
    DOM_PROCESS_1000: 500,
    OID_INJECTION: 200,
    CODE_TRANSFORM: 50,
};

// ============================================================================
// Performance Monitor Class
// ============================================================================

/**
 * Tracks performance metrics across multiple operations.
 * Stores timing data and provides statistical analysis.
 */
export class PerformanceMonitor {
    private metrics: Map<string, number[]> = new Map();
    private enabled: boolean = true;

    constructor(enabled: boolean = true) {
        this.enabled = enabled;
    }

    /**
     * Start timing an operation.
     * Returns a function to call when the operation completes.
     * 
     * @param name - Name of the operation to measure
     * @returns End function that records the duration
     * 
     * @example
     * const end = perfMonitor.start('selection');
     * // ... do work ...
     * end(); // Records duration
     */
    start(name: string): () => number {
        if (!this.enabled) {
            return () => 0;
        }

        const startTime = performance.now();

        return () => {
            const duration = performance.now() - startTime;
            this.record(name, duration);

            if (process.env.NODE_ENV === 'development') {
                console.log(`[Perf] ${name}: ${duration.toFixed(2)}ms`);
            }

            return duration;
        };
    }

    /**
     * Record a duration directly (for external timing).
     */
    record(name: string, duration: number): void {
        if (!this.enabled) return;

        const existing = this.metrics.get(name) || [];
        existing.push(duration);
        this.metrics.set(name, existing);
    }

    /**
     * Time an async operation.
     * 
     * @param name - Operation name
     * @param fn - Async function to time
     * @returns Promise with the function result
     */
    async time<T>(name: string, fn: () => Promise<T>): Promise<T> {
        const end = this.start(name);
        try {
            return await fn();
        } finally {
            end();
        }
    }

    /**
     * Time a sync operation.
     */
    timeSync<T>(name: string, fn: () => T): T {
        const end = this.start(name);
        try {
            return fn();
        } finally {
            end();
        }
    }

    /**
     * Get statistics for a metric.
     */
    getStats(name: string): PerformanceStats | null {
        const values = this.metrics.get(name);
        if (!values || values.length === 0) return null;

        const sorted = [...values].sort((a, b) => a - b);
        const sum = sorted.reduce((a, b) => a + b, 0);

        return {
            avg: sum / sorted.length,
            min: sorted[0],
            max: sorted[sorted.length - 1],
            count: sorted.length,
            p95: sorted[Math.floor(sorted.length * 0.95)] || sorted[sorted.length - 1],
            p99: sorted[Math.floor(sorted.length * 0.99)] || sorted[sorted.length - 1],
        };
    }

    /**
     * Check if a metric is within threshold.
     */
    isWithinThreshold(name: string, threshold: number): boolean {
        const stats = this.getStats(name);
        if (!stats) return true; // No data = assume ok
        return stats.avg <= threshold;
    }

    /**
     * Get all metric names.
     */
    getMetricNames(): string[] {
        return Array.from(this.metrics.keys());
    }

    /**
     * Print a performance report to console.
     */
    report(): void {
        console.group('📊 Performance Report');

        for (const [name, values] of this.metrics) {
            const stats = this.getStats(name)!;
            const status = stats.avg < 100 ? '✅' : stats.avg < 200 ? '⚠️' : '❌';

            console.log(
                `${status} ${name}: avg=${stats.avg.toFixed(2)}ms, ` +
                `min=${stats.min.toFixed(2)}ms, max=${stats.max.toFixed(2)}ms, ` +
                `p95=${stats.p95.toFixed(2)}ms (n=${stats.count})`
            );
        }

        console.groupEnd();
    }

    /**
     * Export metrics as JSON.
     */
    toJSON(): Record<string, PerformanceStats> {
        const result: Record<string, PerformanceStats> = {};

        for (const name of this.metrics.keys()) {
            const stats = this.getStats(name);
            if (stats) {
                result[name] = stats;
            }
        }

        return result;
    }

    /**
     * Clear all recorded metrics.
     */
    reset(): void {
        this.metrics.clear();
    }

    /**
     * Enable or disable monitoring.
     */
    setEnabled(enabled: boolean): void {
        this.enabled = enabled;
    }
}

// ============================================================================
// Global Instance
// ============================================================================

/** Global performance monitor instance */
export const perfMonitor = new PerformanceMonitor(
    process.env.NODE_ENV === 'development'
);

// ============================================================================
// Performance Mark Helpers
// ============================================================================

/**
 * Create a performance mark for browser Performance API.
 * Works in both browser and Node environments.
 * 
 * @param name - Mark name
 * @returns End function to complete the measurement
 * 
 * @example
 * const endMark = markPerformance('selection');
 * // ... do work ...
 * endMark(); // Creates performance measure
 */
export function markPerformance(name: string): () => void {
    const fullName = `deverse:${name}`;
    const startMark = `${fullName}:start`;
    const endMark = `${fullName}:end`;

    try {
        performance.mark(startMark);
    } catch {
        // Performance API not available
        return () => { };
    }

    return () => {
        try {
            performance.mark(endMark);
            performance.measure(fullName, startMark, endMark);
        } catch {
            // Ignore errors
        }
    };
}

/**
 * Get all Deverse performance measures.
 */
export function getPerformanceMeasures(): PerformanceEntryList {
    try {
        return performance.getEntriesByType('measure')
            .filter(e => e.name.startsWith('deverse:'));
    } catch {
        return [];
    }
}

/**
 * Clear all Deverse performance marks and measures.
 */
export function clearPerformanceMarks(): void {
    try {
        performance.clearMarks();
        performance.clearMeasures();
    } catch {
        // Ignore errors
    }
}
