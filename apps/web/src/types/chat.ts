// Frontend VIEW MODELS for the chat timeline. The wire shapes live in
// @deverse/contracts (ChatMessageRecord / AgentActivityRecord / ClarificationRecord);
// these layer on UI concerns — narrow unions, client-generated ids, streaming
// flags, blob preview URLs — and are mapped from the wire records on hydration.

import type {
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
    AgentType,
    ClarificationOption,
    ChatMessageAttachment as ChatMessageAttachmentRecord,
} from '@deverse/contracts';

export type { AgentType, ClarificationOption };

export type ActivityStatus = 'started' | 'complete' | 'failed' | 'running';

export type ActivityType =
    | 'run_bash' | 'edit_file' | 'write_file' | 'write_multiple_files' | 'multi_edit_file'
    | 'read_file' | 'read_multiple_files' | 'list_files' | 'search_files' | 'view_file_outline'
    | 'think' | 'invoke_planning_agent' | 'spawn_phase_executor' | 'update_task_status'
    | 'batch_update_tasks' | 'ask_user' | 'web_search' | 'browser_action'
    | 'generate_design_system' | 'unknown';

export interface RetryDetail {
    attempt: number;
    output?: string;
    error?: string;
    timestamp: number;
}

export interface AgentActivity {
    id: string;
    project_id: string;
    phase_name: string;       // "Building Backend"
    phase_title: string;      // "Setting up authentication"
    thread_id: string;        // grouping key
    agent_type?: AgentType;
    icon?: string;
    activity_type: ActivityType;
    label: string;            // "Installing Dependencies"
    title: string;            // "uv add django"
    result?: string;
    status: ActivityStatus;
    is_retry_group: boolean;
    retry_details: RetryDetail[];
    is_retry?: boolean;
    retry_attempt?: number;
    try_reason?: string;
    run_id?: string;          // groups activities by execution run
    created_at?: string;
    updated_at?: string;
    timestamp?: number;       // from SSE
}

export interface ClarificationRequest {
    id: string;
    project_id: string;
    phase_name: string;
    phase_title: string;
    thread_id: string;
    question: string;
    options: ClarificationOption[];
    user_answer?: string;
    status: 'pending' | 'answered';
    created_at?: string;
}

// Wire attachment + the optimistic client-side blob URL (before upload completes).
export interface ChatMessageAttachment extends ChatMessageAttachmentRecord {
    previewUrl?: string;
}

export interface ChatMessage {
    id: string;
    sender: 'user' | 'agent';
    content: string;
    agentType?: AgentType;
    attachments?: ChatMessageAttachment[];
    created_at?: string;
    timestamp?: number;
    isStreaming?: boolean;      // tokens still arriving
    isThinking?: boolean;       // collapsed pre-tool-call reasoning
    streamMessageId?: string;   // links to AI_TOKEN message_id for dedup
}

// UI grouping helper.
export interface PhaseGroup {
    id: string;
    title: string;
    subPhases: {
        [phaseTitle: string]: {
            id: string;
            title: string;
            activities: (AgentActivity | ClarificationRequest)[];
            status: 'active' | 'complete' | 'idle';
        };
    };
    isActive: boolean;
}

export type TimelineItem = AgentActivity | ClarificationRequest | ChatMessage;

// The dispatch envelope ChatStore.handleEvent switches on (payloads are the contracts).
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
