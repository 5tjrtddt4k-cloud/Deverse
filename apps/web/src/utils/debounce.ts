/**
 * Debounce Utility
 * 
 * Limits the rate at which a function can fire by delaying execution
 * until a specified wait time has passed since the last call.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function debounce<T extends (...args: any[]) => any>(
    func: T,
    wait: number
): (...args: Parameters<T>) => void {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    return (...args: Parameters<T>) => {
        if (timeoutId) {
            clearTimeout(timeoutId);
        }
        timeoutId = setTimeout(() => {
            func(...args);
            timeoutId = null;
        }, wait);
    };
}

/**
 * Debounce with immediate execution on first call.
 * Subsequent calls within the wait period are delayed.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function debounceImmediate<T extends (...args: any[]) => any>(
    func: T,
    wait: number
): (...args: Parameters<T>) => void {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let lastCallTime = 0;

    return (...args: Parameters<T>) => {
        const now = Date.now();

        if (timeoutId) {
            clearTimeout(timeoutId);
        }

        // Execute immediately if enough time has passed
        if (now - lastCallTime >= wait) {
            func(...args);
            lastCallTime = now;
        } else {
            // Otherwise, schedule for later
            timeoutId = setTimeout(() => {
                func(...args);
                lastCallTime = Date.now();
                timeoutId = null;
            }, wait - (now - lastCallTime));
        }
    };
}

/**
 * Throttle utility - ensures function is called at most once per wait period.
 * Unlike debounce, throttle guarantees periodic execution during rapid calls.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function throttle<T extends (...args: any[]) => any>(
    func: T,
    wait: number
): (...args: Parameters<T>) => void {
    let lastCallTime = 0;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    return (...args: Parameters<T>) => {
        const now = Date.now();
        const remaining = wait - (now - lastCallTime);

        if (remaining <= 0) {
            if (timeoutId) {
                clearTimeout(timeoutId);
                timeoutId = null;
            }
            func(...args);
            lastCallTime = now;
        } else if (!timeoutId) {
            timeoutId = setTimeout(() => {
                func(...args);
                lastCallTime = Date.now();
                timeoutId = null;
            }, remaining);
        }
    };
}
