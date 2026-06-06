// Port of apps/agents/utils/retry.py (feat/bun-monorepo).
// CircuitBreaker + error classification + exponential backoff with jitter.

// ── Error types ───────────────────────────────────────────────────────────────

export class TransientModelError extends Error {
  constructor(msg: string) { super(msg); this.name = "TransientModelError"; }
}
export class RateLimitError extends TransientModelError {
  constructor(msg: string) { super(msg); this.name = "RateLimitError"; }
}
export class ModelTimeoutError extends TransientModelError {
  constructor(msg: string) { super(msg); this.name = "ModelTimeoutError"; }
}
export class ServiceUnavailableError extends TransientModelError {
  constructor(msg: string) { super(msg); this.name = "ServiceUnavailableError"; }
}
export class CircuitOpenError extends Error {
  constructor(msg: string) { super(msg); this.name = "CircuitOpenError"; }
}
export class AuthenticationError extends Error {
  constructor(msg: string) { super(msg); this.name = "AuthenticationError"; }
}

// ── Error classification ──────────────────────────────────────────────────────

export function wrapModelError(e: Error): Error {
  const s = e.message.toLowerCase();

  const rateLimitPatterns = ["rate limit", "rate_limit", "ratelimit", "429", "quota exceeded", "too many requests", "resource exhausted", "resourceexhausted"];
  if (rateLimitPatterns.some(p => s.includes(p))) return new RateLimitError(`Rate limit: ${e.message}`);

  const timeoutPatterns = ["timeout", "timed out", "deadline exceeded", "deadlineexceeded"];
  if (timeoutPatterns.some(p => s.includes(p))) return new ModelTimeoutError(`Timeout: ${e.message}`);

  const unavailablePatterns = ["503", "529", "overloaded", "service unavailable", "temporarily unavailable", "server error", "500", "502"];
  if (unavailablePatterns.some(p => s.includes(p))) return new ServiceUnavailableError(`Service unavailable: ${e.message}`);

  const authPatterns = ["401", "403", "unauthorized", "forbidden", "invalid api key", "invalid_api_key", "authentication", "permission denied"];
  if (authPatterns.some(p => s.includes(p))) return new AuthenticationError(`Auth error: ${e.message}`);

  return e;
}

export function isRetryableError(e: Error): boolean {
  return e instanceof TransientModelError || e instanceof RateLimitError || e instanceof ModelTimeoutError || e instanceof ServiceUnavailableError;
}

/** Extract Retry-After seconds from an error, if present. */
export function getRetryAfterDelay(e: unknown): number | null {
  const response = (e as Record<string, unknown>)?.response as Record<string, unknown> | undefined;
  const headers = response?.headers as Record<string, string> | undefined;
  if (headers) {
    const ra = headers["Retry-After"] ?? headers["retry-after"];
    if (ra) {
      const n = parseFloat(ra);
      if (!isNaN(n)) return n;
    }
  }
  const match = String(e).match(/retry[- _]?after[: ]+([\d.]+)/i);
  if (match) {
    const n = parseFloat(match[1]!);
    if (!isNaN(n)) return n;
  }
  return null;
}

// ── Exponential backoff ───────────────────────────────────────────────────────

export function exponentialBackoff(
  attempt: number,
  base = 1.0,
  maxDelay = 60.0,
  jitter = true,
): number {
  let delay = base * Math.pow(2, attempt);
  delay = Math.min(delay, maxDelay);
  if (jitter) delay = delay * (0.5 + Math.random());
  return delay;
}

// ── Circuit Breaker ───────────────────────────────────────────────────────────

type CBState = "closed" | "open" | "half_open";

export class CircuitBreaker {
  private state: CBState = "closed";
  private failureCount = 0;
  private successCount = 0;
  private lastFailureTime: number | null = null;

  constructor(
    private readonly failureThreshold = 5,
    private readonly resetTimeoutMs = 60_000,
    private readonly halfOpenSuccesses = 2,
    readonly name = "default",
  ) {}

  get failures(): number { return this.failureCount; }
  get currentState(): CBState { return this.state; }

  recordFailure(): void {
    this.failureCount++;
    this.successCount = 0;
    this.lastFailureTime = Date.now();
    if (this.failureCount >= this.failureThreshold) this.state = "open";
  }

  recordSuccess(): void {
    if (this.state === "half_open") {
      this.successCount++;
      if (this.successCount >= this.halfOpenSuccesses) {
        this.state = "closed";
        this.failureCount = 0;
        this.successCount = 0;
      }
    } else {
      this.failureCount = 0;
    }
  }

  canProceed(): boolean {
    if (this.state === "closed" || this.state === "half_open") return true;
    if (this.lastFailureTime !== null && Date.now() - this.lastFailureTime >= this.resetTimeoutMs) {
      this.state = "half_open";
      this.successCount = 0;
      return true;
    }
    return false;
  }

  reset(): void {
    this.state = "closed";
    this.failureCount = 0;
    this.successCount = 0;
    this.lastFailureTime = null;
  }
}

/** Global circuit breaker for model API calls (mirrors Python's module-level instance). */
export const modelCircuitBreaker = new CircuitBreaker(5, 60_000, 2, "model_api");
