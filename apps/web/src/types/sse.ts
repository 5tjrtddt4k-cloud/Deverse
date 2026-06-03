export type AgentType = 'orchestrator' | 'planner' | 'backend' | 'frontend';
export type Audience = 'user' | 'orchestrator';
export type ActivityStatus = 'running' | 'complete' | 'failed' | 'error';

// Base event structure
export interface SSEEvent<T = unknown> {
    type: string;
    thread_id: string;
    timestamp: number;
    data: T;
}

// ACTIVITY event (tool execution)
export interface ActivityEventData {
    id: string;                    // 8-char UUID for matching start→end
    tool: string;                  // e.g., 'write_file', 'run_bash'
    type: string;                  // Category: 'file_editing', 'bash_running', etc.
    icon: string;                  // Emoji: ✨📝⚡🔍 etc.
    label: string;                 // Human action: 'Editing', 'Running', etc.
    title: string;                 // File name or command preview
    status: ActivityStatus;
    output_preview?: string;       // First 100 chars of output
    error?: string;                // Error message if failed
    agent_type: AgentType;
    phase_name?: string;           // Card title (e.g., "Building Backend")
    phase_title?: string;          // Phase section title (e.g., "Setting up authentication")
    is_retry?: boolean;
    retry_attempt?: number;
    try_reason?: string;           // Why retrying (max 80 chars)
}

export interface ActivityEvent extends SSEEvent<ActivityEventData> {
    type: 'ACTIVITY';
}

// AI_MESSAGE event (agent response)
export interface AIMessageEventData {
    content: string;
    agent_type: AgentType;
    audience: Audience;            // CRITICAL: 'user' = show, 'orchestrator' = hide
}

export interface AIMessageEvent extends SSEEvent<AIMessageEventData> {
    type: 'AI_MESSAGE';
}

// CLARIFICATION_NEEDED event (human-in-the-loop)
export interface ClarificationOption {
    key: string;
    label: string;
    is_other?: boolean;
}

export interface ClarificationEventData {
    thread_id: string;
    source_agent: AgentType;
    question: string;
    options: ClarificationOption[];
}

export interface ClarificationEvent extends SSEEvent<ClarificationEventData> {
    type: 'CLARIFICATION_NEEDED';
}

// AGENT_START event (agent spawned → Activity Card created)
export interface AgentStartEventData {
    phase_name: string;
    phase_number?: number;
    agent_type: AgentType;
    task_ids?: string[];
    display_title?: string;
}

export interface AgentStartEvent extends SSEEvent<AgentStartEventData> {
    type: 'AGENT_START';
}

// AGENT_COMPLETE event (agent finished → Card marked complete)
export interface AgentCompleteEventData {
    phase_name: string;
    agent_type: AgentType;
    status: string;                // '✅' or similar
    result?: string;
}

export interface AgentCompleteEvent extends SSEEvent<AgentCompleteEventData> {
    type: 'AGENT_COMPLETE';
}

// PHASE_START event (task started → Collapsible section opened)
export interface PhaseStartEventData {
    task_id: string;               // e.g., "B2-01"
    phase_title: string;           // e.g., "Setup authentication"
}

export interface PhaseStartEvent extends SSEEvent<PhaseStartEventData> {
    type: 'PHASE_START';
}

// PHASE_COMPLETE event (task finished → Section marked complete)
export interface PhaseCompleteEventData {
    task_id: string;
    phase_title: string;
}

export interface PhaseCompleteEvent extends SSEEvent<PhaseCompleteEventData> {
    type: 'PHASE_COMPLETE';
}

// TOKEN_USAGE event
export interface TokenUsageEventData {
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
    cache_read_tokens?: number;
    reasoning_tokens?: number;
    model?: string;
    agent: string;
}

export interface TokenUsageEvent extends SSEEvent<TokenUsageEventData> {
    type: 'TOKEN_USAGE';
}

// TOKEN_BUDGET_WARNING event
export interface TokenBudgetWarningData {
    budget: {
        model: string;
        total_tokens: number;
        budget_percentage: number;
        cost_usd: number;
        by_agent: Record<string, { input: number; output: number }>;
    };
    warning?: string;
}

export interface TokenBudgetWarningEvent extends SSEEvent<TokenBudgetWarningData> {
    type: 'TOKEN_BUDGET_WARNING';
}

// CREDIT_EXHAUSTED event (billing)
export interface CreditExhaustedEventData {
    project_id: string;
    thread_id: string;
    message: string;
}

export interface CreditExhaustedEvent extends SSEEvent<CreditExhaustedEventData> {
    type: 'CREDIT_EXHAUSTED';
}

// STATUS event
export interface StatusEventData {
    status: 'idle' | 'working' | 'error';
    message: string;
}

export interface StatusEvent extends SSEEvent<StatusEventData> {
    type: 'STATUS';
}

// ERROR event
export interface ErrorEventData {
    error: string;
    error_code?: string;  // 'AGENT_TIMEOUT' | 'AUTH_ERROR' | 'RATE_LIMIT' | 'SERVICE_UNAVAILABLE'
}

export interface ErrorEvent extends SSEEvent<ErrorEventData> {
    type: 'ERROR';
}

// LOOP_DETECTED event (agent stuck detection)
export interface LoopDetectedEventData {
    tool: string;
    args_hash: string;
    repeat_count: number;
}

export interface LoopDetectedEvent extends SSEEvent<LoopDetectedEventData> {
    type: 'LOOP_DETECTED';
}

// AI_TOKEN event (streaming token chunk)
export interface AITokenEventData {
    message_id: string;        // Groups tokens into one message bubble
    token: string;             // The token chunk
    agent_type: AgentType;
}

// AI_TOKEN_END event (streaming complete)
export interface AITokenEndEventData {
    message_id: string;
    agent_type: AgentType;
}

// AI_THINKING_END event (LLM was thinking before tool call — collapse on frontend)
export interface AIThinkingEndEventData {
    message_id: string;
    agent_type: AgentType;
}

// THOUGHT event
export interface ThoughtEventData {
    thought: string;
}

export interface ThoughtEvent extends SSEEvent<ThoughtEventData> {
    type: 'THOUGHT';
}

// Connection events
export interface ConnectedEventData {
    message: string;
    rate_limit: number;
}

export interface HeartbeatEventData {
    timestamp: number;
    events_sent: number;
}

export interface DisconnectedEventData {
    reason: string;
    message: string;
}

// NEW_COMMIT event (auto-commit after phase)
export interface NewCommitEventData {
    repo: string; // "backend" | "frontend"
    message: string;
}

export interface NewCommitEvent extends SSEEvent<NewCommitEventData> {
    type: 'NEW_COMMIT';
}

// PUSH_COMPLETE event
export interface PushCompleteEventData {
    repo: string;
}

export interface PushCompleteEvent extends SSEEvent<PushCompleteEventData> {
    type: 'PUSH_COMPLETE';
}

// PUSH_FAILED event
export interface PushFailedEventData {
    repo: string;
    error: string;
}

export interface PushFailedEvent extends SSEEvent<PushFailedEventData> {
    type: 'PUSH_FAILED';
}

// USER_PUSH_COMPLETE event (GitHub connection sync)
export interface UserPushCompleteEventData {
    repo_full_name: string;
    status: string;
    agent_type: string;
}

export interface UserPushCompleteEvent extends SSEEvent<UserPushCompleteEventData> {
    type: 'USER_PUSH_COMPLETE';
}

// USER_PUSH_FAILED event (GitHub connection sync)
export interface UserPushFailedEventData {
    error: string;
    agent_type: string;
}

export interface UserPushFailedEvent extends SSEEvent<UserPushFailedEventData> {
    type: 'USER_PUSH_FAILED';
}

// Union type for all events
export type AgentSSEEvent =
    | ActivityEvent
    | AIMessageEvent
    | ClarificationEvent
    | AgentStartEvent
    | AgentCompleteEvent
    | PhaseStartEvent
    | PhaseCompleteEvent
    | TokenUsageEvent
    | TokenBudgetWarningEvent
    | CreditExhaustedEvent
    | StatusEvent
    | ErrorEvent
    | ThoughtEvent
    | LoopDetectedEvent
    | NewCommitEvent
    | PushCompleteEvent
    | PushFailedEvent
    | UserPushCompleteEvent
    | UserPushFailedEvent;

// Type guards
export function isUserMessage(event: AIMessageEvent): boolean {
    return event.data.audience === 'user';
}

export function shouldRenderInline(event: ActivityEvent): boolean {
    // ✅ FIX: Only orchestrator shows inline, planner gets its own card
    return event.data.agent_type === 'orchestrator';
}

export function isRetryActivity(event: ActivityEvent): boolean {
    return event.data.is_retry === true;
}
