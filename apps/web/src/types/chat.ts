export type ActivityStatus = 'started' | 'complete' | 'failed' | 'running';

export type ActivityType =
    | 'run_bash'
    | 'edit_file'
    | 'write_file'
    | 'write_multiple_files'
    | 'multi_edit_file'
    | 'read_file'
    | 'read_multiple_files'
    | 'list_files'
    | 'search_files'
    | 'view_file_outline'
    | 'think'
    | 'invoke_planning_agent'
    | 'spawn_phase_executor'
    | 'update_task_status'
    | 'batch_update_tasks'
    | 'ask_user'
    | 'web_search'
    | 'browser_action'
    | 'generate_design_system'
    | 'unknown';

export interface RetryDetail {
    attempt: number;
    output?: string;
    error?: string;
    timestamp: number;
}

export interface AgentActivity {
    id: string; // db id or uuid
    project_id: string;

    // Hierarchy
    phase_name: string;      // Level 1: "Building Backend"
    phase_title: string; // Level 2: "Setting up authentication"
    thread_id: string;       // Grouping key

    // Details
    agent_type?: AgentType;  // Added for Phase 8 routing
    icon?: string;           // Added for InlineActivity
    activity_type: ActivityType;
    label: string;           // Level 3: "Installing Dependencies"
    title: string;           // Detail: "uv add django"
    result?: string;         // Tool output / Return block
    status: ActivityStatus;

    // Retry Logic
    is_retry_group: boolean;
    retry_details: RetryDetail[];
    is_retry?: boolean;      // Added for Phase 8
    retry_attempt?: number;  // Added for Phase 8
    try_reason?: string;     // Added for Phase 8

    // Execution grouping
    run_id?: string;  // Groups activities by execution run

    // Timestamps
    created_at?: string;
    updated_at?: string;
    timestamp?: number; // From SSE
}

export interface ClarificationRequest {
    id: string;
    project_id: string;

    // Hierarchy
    phase_name: string;
    phase_title: string;
    thread_id: string;

    // Interaction
    question: string;
    options: ClarificationOption[];  // Structured options, not just strings
    user_answer?: string;
    status: 'pending' | 'answered';

    created_at?: string;
}

export interface ChatMessageAttachment {
    id?: string;
    filename: string;
    mime_type?: string;
    file_size?: number;
    url?: string;           // Server URL (from chat-history hydration)
    previewUrl?: string;    // Client-side blob URL (optimistic UI before upload)
}

export interface ChatMessage {
    id: string;
    sender: 'user' | 'agent';
    content: string;
    agentType?: AgentType; // Track which agent sent it
    attachments?: ChatMessageAttachment[];
    created_at?: string;
    timestamp?: number;
    isStreaming?: boolean;       // True while tokens are still arriving
    isThinking?: boolean;        // True when LLM was "thinking" before a tool call (collapsed)
    streamMessageId?: string;   // Links to AI_TOKEN message_id for dedup
}

// Grouping Helper for UI
export interface PhaseGroup {
    id: string; // phase_name
    title: string; // phase_name
    subPhases: {
        [phaseTitle: string]: {
            id: string; // phase_title
            title: string; // phase_title
            activities: (AgentActivity | ClarificationRequest)[];
            status: 'active' | 'complete' | 'idle';
        }
    };
    isActive: boolean;
}

export type TimelineItem = AgentActivity | ClarificationRequest | ChatMessage;

import {
    ActivityEventData,
    AIMessageEventData,
    AITokenEventData,
    AITokenEndEventData,
    AIThinkingEndEventData,
    ClarificationEventData,
    AgentStartEventData,
    AgentCompleteEventData,
    PhaseStartEventData,
    PhaseCompleteEventData,
    TokenUsageEventData,
    TokenBudgetWarningData,
    CreditExhaustedEventData,
    StatusEventData,
    ErrorEventData,
    ThoughtEventData,
    LoopDetectedEventData,
    AgentType
} from '@deverse/contracts';

export type { AgentType };

export type AgentEvent =
    | { type: 'ACTIVITY'; thread_id: string; payload: ActivityEventData }
    | { type: 'AGENT_START'; thread_id: string; payload: AgentStartEventData }
    | { type: 'AGENT_COMPLETE'; thread_id: string; payload: AgentCompleteEventData }
    | { type: 'PHASE_START'; thread_id: string; payload: PhaseStartEventData }
    | { type: 'PHASE_COMPLETE'; thread_id: string; payload: PhaseCompleteEventData }
    | { type: 'AI_MESSAGE'; thread_id: string; payload: AIMessageEventData }
    | { type: 'USER_MESSAGE'; thread_id: string; payload: { content: string; attachments?: ChatMessageAttachment[] } }
    | { type: 'AGENT_CONTEXT'; thread_id: string; payload: { agent_type: AgentType } }
    | { type: 'STATUS'; thread_id: string; payload: StatusEventData }
    | { type: 'ERROR'; thread_id: string; payload: ErrorEventData }
    | { type: 'TOKEN_USAGE'; thread_id: string; payload: TokenUsageEventData }
    | { type: 'TOKEN_BUDGET_WARNING'; thread_id: string; payload: TokenBudgetWarningData }
    | { type: 'THOUGHT'; thread_id: string; payload: ThoughtEventData }
    | { type: 'LOG'; thread_id: string; payload: { message: string } }
    | { type: 'CLARIFICATION_NEEDED'; thread_id: string; payload: ClarificationEventData }
    | { type: 'CREDIT_EXHAUSTED'; thread_id: string; payload: CreditExhaustedEventData }
    | { type: 'LOOP_DETECTED'; thread_id: string; payload: LoopDetectedEventData }
    | { type: 'AI_TOKEN'; thread_id: string; payload: AITokenEventData }
    | { type: 'AI_TOKEN_END'; thread_id: string; payload: AITokenEndEventData }
    | { type: 'AI_THINKING_END'; thread_id: string; payload: AIThinkingEndEventData };


// Clarification option from backend
export interface ClarificationOption {
    key: string;      // "A", "B", "C", "D"
    label: string;    // The option text
    is_other?: boolean; // True for "Other" option
}

// Clarification request payload from backend
export interface ClarificationPayload {
    thread_id: string;  // Thread to resume when answering
    question: string;
    options: ClarificationOption[];
    source_thread?: string;  // Sub-agent thread that asked
}

// Token usage payload structure
export interface TokenUsagePayload {
    input_tokens: number;
    output_tokens: number;
    total_tokens?: number;
}
