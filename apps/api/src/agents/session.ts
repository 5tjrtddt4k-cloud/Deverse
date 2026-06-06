// Async run sessions + SSE fan-out registry.
//
// Port of apps/agents/agent_manager.py's AgentSession + the global registries,
// adapted to Node's single event loop. Django needed threading.Lock +
// call_soon_threadsafe() because orchestrator.invoke() ran in a worker thread;
// here the agent runs as a Promise on the one loop, so publish() is a plain
// synchronous fan-out — no locks, no cross-thread scheduling.

export type SseEvent = Record<string, unknown> & {
  type?: string;
  _sse_event?: string;
  _id?: number;
  _ts?: number;
};

// ── AsyncQueue — the asyncio.Queue equivalent (single-consumer per subscriber) ─
// get() resolves with the next event, or with the TIMEOUT sentinel after `ms`.

export const TIMEOUT = Symbol("queue-timeout");

export class AsyncQueue {
  private items: SseEvent[] = [];
  private waiters: Array<(v: SseEvent) => void> = [];
  private closed = false;

  constructor(private readonly maxSize = 500) {}

  put(event: SseEvent): void {
    if (this.closed) return;
    const waiter = this.waiters.shift();
    if (waiter) {
      waiter(event);
      return;
    }
    if (this.items.length >= this.maxSize) {
      // Backpressure: drop oldest (matches asyncio.QueueFull "drop" behaviour).
      this.items.shift();
    }
    this.items.push(event);
  }

  /** Resolve with the next event, or TIMEOUT after `ms` (for heartbeats). */
  get(ms: number): Promise<SseEvent | typeof TIMEOUT> {
    const buffered = this.items.shift();
    if (buffered !== undefined) return Promise.resolve(buffered);
    if (this.closed) return Promise.resolve(TIMEOUT);

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        const i = this.waiters.indexOf(onEvent);
        if (i !== -1) this.waiters.splice(i, 1);
        resolve(TIMEOUT);
      }, ms);
      const onEvent = (v: SseEvent) => {
        clearTimeout(timer);
        resolve(v);
      };
      this.waiters.push(onEvent);
    });
  }

  get size(): number {
    return this.items.length;
  }

  close(): void {
    this.closed = true;
    for (const w of this.waiters.splice(0)) {
      // Wake any blocked getters so the SSE loop can exit.
      (w as unknown as (v: typeof TIMEOUT) => void)(TIMEOUT);
    }
  }
}

// ── AgentSession — one running agent per project ──────────────────────────────

export class AgentSession {
  readonly startedAt = Date.now();
  private readonly subscribers = new Set<AsyncQueue>();
  private buffer: SseEvent[] = [];
  private readonly bufferMax = 200;
  private eventCounter = 0;

  // Whether the underlying run is still in flight. The run manager flips this.
  running = true;

  // AbortController whose signal the run loop watches for stop().
  readonly abort = new AbortController();

  constructor(
    readonly projectId: string,
    readonly runId: string,
  ) {}

  /**
   * Publish an SSE event. Called by the run manager, the stream consumer, and
   * (via context.publish_fn) by Phase-7 tools. Assigns a monotonic _id used as
   * the SSE Last-Event-ID, buffers for reconnect replay, and fans out to live
   * subscribers and the project-level queues.
   */
  publish = (event: SseEvent): void => {
    this.eventCounter += 1;
    const ev: SseEvent = { ...event, _id: this.eventCounter, _ts: Date.now() / 1000 };

    this.buffer.push(ev);
    if (this.buffer.length > this.bufferMax) {
      this.buffer = this.buffer.slice(-this.bufferMax);
    }

    for (const q of this.subscribers) q.put(ev);
    for (const q of projectQueues.get(this.projectId) ?? []) q.put(ev);
  };

  /** Replay buffered events after lastEventId into a queue (reconnect recovery). */
  replay(q: AsyncQueue, lastEventId?: number): void {
    for (const ev of this.buffer) {
      if (lastEventId == null || (ev._id ?? 0) > lastEventId) q.put(ev);
    }
  }

  subscribe(lastEventId?: number): AsyncQueue {
    const q = new AsyncQueue(500);
    this.replay(q, lastEventId);
    this.subscribers.add(q);
    return q;
  }

  unsubscribe(q: AsyncQueue): void {
    this.subscribers.delete(q);
  }
}

// ── Global registries (replace the agent_active:* Redis keys) ─────────────────

const sessions = new Map<string, AgentSession>();

// Per-project SSE subscriber queues — stable across the agent lifecycle so an
// SSE connection made on page-load still receives events from a later run.
const projectQueues = new Map<string, Set<AsyncQueue>>();

export function getSession(projectId: string): AgentSession | undefined {
  return sessions.get(projectId);
}

export function setSession(session: AgentSession): void {
  sessions.set(session.projectId, session);
}

export function deleteSession(projectId: string, runId: string): void {
  const s = sessions.get(projectId);
  if (s && s.runId === runId && !s.running) sessions.delete(projectId);
}

/**
 * Subscribe to a project's event stream. Works even when no agent is running.
 * Replays the active session's buffer (after lastEventId) for reconnect recovery.
 */
export function subscribeProject(projectId: string, lastEventId?: number): AsyncQueue {
  const q = new AsyncQueue(500);

  const session = sessions.get(projectId);
  if (session) session.replay(q, lastEventId);

  let set = projectQueues.get(projectId);
  if (!set) {
    set = new Set();
    projectQueues.set(projectId, set);
  }
  set.add(q);
  return q;
}

export function unsubscribeProject(projectId: string, q: AsyncQueue): void {
  const set = projectQueues.get(projectId);
  if (set) {
    set.delete(q);
    if (set.size === 0) projectQueues.delete(projectId);
  }
}

/**
 * Publish an event to a project from outside a run (e.g. the manual scaffold
 * route emitting CANVAS_FRAME_ADDED). Routes to the active session if present,
 * else straight to project-level subscribers. Mirrors publish_to_project().
 */
export function publishToProject(projectId: string, event: SseEvent): void {
  const session = sessions.get(projectId);
  if (session) {
    session.publish(event);
    return;
  }
  const ev: SseEvent = { ...event, _ts: event._ts ?? Date.now() / 1000 };
  for (const q of projectQueues.get(projectId) ?? []) q.put(ev);
}
