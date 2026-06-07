import { makeAutoObservable, runInAction } from 'mobx';
import type { RootStore } from './RootStore';
import {
    AgentActivity,
    ClarificationRequest,
    ChatMessage,
    AgentEvent,
    TimelineItem,
    ClarificationOption,
    AgentType
} from '@/types/chat';
import { ActivityEventData } from '@deverse/contracts';
import { getEditorEngineInstance } from '@/stores/editor';
import { API_URL } from '@/config/env';


/**
 * Safely coerce SSE payload content to a string.
 * LangChain may send content as an array of {type,text} objects instead of a plain string.
 */
function normalizeContent(raw: unknown): string {
    if (typeof raw === 'string') return raw;
    if (Array.isArray(raw)) {
        return raw
            .map((item: any) => (typeof item === 'string' ? item : item?.text ?? ''))
            .join('');
    }
    if (raw && typeof raw === 'object') {
        return (raw as any).text ?? JSON.stringify(raw);
    }
    return String(raw ?? '');
}

export class ChatStore {
    rootStore: RootStore;

    // Project Scoping — prevents cross-project event bleed
    currentProjectId: string | null = null;

    // Timeline Data
    activities: Map<string, AgentActivity> = new Map();
    clarificationRequests: Map<string, ClarificationRequest> = new Map();
    messages: ChatMessage[] = [];

    // UI State
    activePhase: string | null = null;
    activeAgentTypes: Set<AgentType> = new Set();  // Track which agent types are active (supports concurrency)
    activePhaseTitle: string | null = null;  // Track current phase title (task description)
    isConnected: boolean = false;
    isLoading: boolean = false;
    isAiWorking: boolean = false;  // True when agent is actively processing
    isHydrating: boolean = false;  // True while fetching chat history from server (project switch)
    inputValue: string = '';

    // Pause/Resume State
    isAgentPaused: boolean = false;  // True when agent work is paused
    pausedReason: string | null = null;  // Why the agent was paused

    // Token Usage Tracking
    totalInputTokens: number = 0;
    totalOutputTokens: number = 0;
    totalCacheReadTokens: number = 0;
    totalReasoningTokens: number = 0;
    modelName: string | null = null;
    budgetWarning: string | null = null;
    lastError: { message: string; timestamp: Date } | null = null;

    // Clarification State (for showing modal when agent needs input)
    pendingClarification: {
        threadId: string;  // Thread to resume when answering
        question: string;
        options: ClarificationOption[];
        sourceThread?: string;
    } | null = null;

    // Token Streaming: maps message_id → partial message being streamed
    streamingMessages: Map<string, { id: string; content: string; agentType?: string }> = new Map();

    // Agent Status Context: what the agent is currently doing (for status bar)
    agentStatusText: string = '';
    agentStatusPhase: string = '';  // 'planner' | 'backend' | 'frontend' | ''

    // Heartbeat Tracking
    lastHeartbeat: number = 0;

    // Stop guard: prevents in-flight SSE events from re-enabling isAiWorking
    // after user clicks Stop. Checked for 10s after a stop action.
    lastStoppedAt: number | null = null;

    // Navigation state (TopBar triggers via requestNavigation)
    pendingNavigationUrl: string | null = null;

    // Leave confirmation modal: shown when user tries to navigate away while agent is working
    showLeaveModal: boolean = false;
    leaveTargetUrl: string | null = null;
    leaveCallback: (() => void) | null = null;


    constructor(rootStore: RootStore) {
        this.rootStore = rootStore;
        makeAutoObservable(this, {
            leaveCallback: false,  // Don't make callback observable
        });
    }

    // =========================================================================
    // Computed Views (for UI Rendering)
    // =========================================================================

    get timelineItems(): TimelineItem[] {
        const allItems: TimelineItem[] = [
            ...Array.from(this.activities.values()),
            ...Array.from(this.clarificationRequests.values()),
            ...this.messages
        ];

        // Sort by creation time
        return allItems.sort((a, b) => {
            const tA = new Date(a.created_at || 0).getTime();
            const tB = new Date(b.created_at || 0).getTime();
            return tA - tB;
        });
    }

    get groupedTimelineItems() {
        type RenderableItem =
            | { type: 'message', message: ChatMessage }
            | { type: 'activity_card', phase: string, activities: AgentActivity[] }
            | { type: 'clarification', request: ClarificationRequest };

        const isActivity = (i: TimelineItem): i is AgentActivity => 'activity_type' in i;
        const isClarification = (i: TimelineItem): i is ClarificationRequest => 'question' in i && 'options' in i;

        const allItems = this.timelineItems; // already sorted by created_at

        const agentTypeDisplayNames: Record<string, string> = {
            planner: 'Planning the development',
            backend: 'Building Backend',
            frontend: 'Building Frontend',
            orchestrator: 'Processing',
        };

        // Pass 1: Build activity card groups (skip orchestrator — it communicates via AI_MESSAGE text)
        // Group by run_id + agent_type so each execution run gets its own card
        const cardGroups = new Map<string, { activities: AgentActivity[]; firstTimestamp: string; displayName: string }>();

        // Orchestrator activities are always hidden — they are internal coordination
        // (spawn_phase_executor, read_file, think). The orchestrator communicates
        // to the user via AI_MESSAGE text bubbles, not activity cards.
        const showOrchestratorActivities = false;

        for (const item of allItems) {
            if (!isActivity(item)) continue;
            if (!item.agent_type) continue;

            // Orchestrator activities are internal tool calls (invoke_planning_agent,
            // read_file, etc.) — hidden from user for full_stack_app and frontend_only.
            // But for data_visualizer and slides, orchestrator does the work directly.
            if (item.agent_type === 'orchestrator' && !showOrchestratorActivities) continue;

            if (item.agent_type === 'planner' || item.agent_type === 'backend' || item.agent_type === 'frontend' || item.agent_type === 'orchestrator') {
                // Group by run_id + agent_type to isolate cards per execution run
                const groupKey = item.run_id
                    ? `${item.run_id}_${item.agent_type}`
                    : item.agent_type;  // fallback for legacy activities without run_id

                if (!cardGroups.has(groupKey)) {
                    cardGroups.set(groupKey, {
                        activities: [],
                        firstTimestamp: item.created_at || new Date().toISOString(),
                        displayName: agentTypeDisplayNames[item.agent_type] || item.agent_type,
                    });
                }
                cardGroups.get(groupKey)!.activities.push(item);
            }
        }

        // Pass 2: Build timestamped entries for chronological sorting
        type TimestampedEntry = { timestamp: string; item: RenderableItem };
        const entries: TimestampedEntry[] = [];

        // Add messages and clarifications
        for (const item of allItems) {
            if (isClarification(item)) {
                entries.push({
                    timestamp: item.created_at || '',
                    item: { type: 'clarification', request: item }
                });
            } else if (!isActivity(item)) {
                entries.push({
                    timestamp: (item as ChatMessage).created_at || '',
                    item: { type: 'message', message: item as ChatMessage }
                });
            }
        }

        // Add card groups at the time of their first activity
        for (const [_groupKey, group] of cardGroups.entries()) {
            entries.push({
                timestamp: group.firstTimestamp,
                item: {
                    type: 'activity_card',
                    phase: group.displayName,
                    activities: group.activities
                }
            });
        }

        // Sort everything chronologically
        entries.sort((a, b) => {
            const tA = new Date(a.timestamp || 0).getTime();
            const tB = new Date(b.timestamp || 0).getTime();
            return tA - tB;
        });

        return entries.map(e => e.item);
    }

    // Visual editing is allowed when NO frontend agent is active
    // Backend/Planner/Orchestrator agents don't trigger HMR, so visual editing is safe
    get isVisualEditingAllowed(): boolean {
        return !this.activeAgentTypes.has('frontend');
    }

    get groupedPhases() {
        const groups: {
            [phaseName: string]: {
                [subPhase: string]: (AgentActivity | ClarificationRequest)[]
            }
        } = {};

        // Process activities
        this.activities.forEach(act => {
            const phase = act.phase_name || "General";
            const sub = act.phase_title || "General";

            if (!groups[phase]) groups[phase] = {};
            if (!groups[phase][sub]) groups[phase][sub] = [];

            groups[phase][sub].push(act);
        });

        // Process clarifications (merged into same hierarchy)
        this.clarificationRequests.forEach(req => {
            const phase = req.phase_name || "General";
            const sub = req.phase_title || "General";

            if (!groups[phase]) groups[phase] = {};
            if (!groups[phase][sub]) groups[phase][sub] = [];

            groups[phase][sub].push(req);
        });

        return groups;
    }

    // =========================================================================
    // Actions
    // =========================================================================

    /**
     * Set the current project and synchronously clear stale state.
     * Must be called BEFORE hydrateFromServer() when switching projects.
     * This prevents the user from seeing Project A's chat in Project B.
     */
    setCurrentProject(projectId: string) {
        if (this.currentProjectId !== projectId) {
            console.log(`[ChatStore] Switching project: ${this.currentProjectId} → ${projectId}`);
            this.isHydrating = true;
            this.reset();
            this.currentProjectId = projectId;
        }
    }

    /**
     * Synchronously reset all chat state.
     * Called on project switch to prevent cross-project data bleed.
     */
    reset() {
        this.activities.clear();
        this.messages = [];
        this.clarificationRequests.clear();
        this.activePhase = null;
        this.activeAgentTypes.clear();
        this.activePhaseTitle = null;
        this.isAiWorking = false;
        this.totalInputTokens = 0;
        this.totalOutputTokens = 0;
        this.totalCacheReadTokens = 0;
        this.totalReasoningTokens = 0;
        this.modelName = null;
        this.budgetWarning = null;
        this.lastError = null;
        this.pendingClarification = null;
    }

    setInputValue(val: string) {
        this.inputValue = val;
    }

    setConnectionStatus(connected: boolean) {
        this.isConnected = connected;
    }

    handleHeartbeat(timestamp: number) {
        this.lastHeartbeat = timestamp;
    }

    // Main Event Handler
    handleEvent(event: AgentEvent) {
        // Guard: Drop all events while the agent is paused.
        // Sub-tasks (execute_single_phase_task) may outlive the stop/pause action
        // because we can only revoke the main orchestrator task ID stored in Redis —
        // sub-task IDs dispatched via concurrent_phase_executor are never tracked.
        // Dropping events here prevents stale "Running" spinners and activity updates
        // from appearing in the UI after the user clicks Stop or Pause.
        // STATUS(idle) is the one exception: it confirms the backend has wound down.
        // Only block events during server restart pause (checkpoint recovery).
        // Manual stop does NOT pause — user can send new messages immediately.
        if (this.isAgentPaused && this.pausedReason === 'server_restart') {
            if (event.type === 'STATUS' && (event.payload as any).status === 'idle') {
                this.isAiWorking = false;
            }
            return;
        }

        // Guard: Reject events from a different project (stale SSE connection race)
        const payload = event.payload as any;
        const eventProjectId = payload?.project_id || payload?.thread_id;
        if (eventProjectId && this.currentProjectId && eventProjectId !== this.currentProjectId) {
            console.warn(`[ChatStore] Ignoring event for project ${eventProjectId} (current: ${this.currentProjectId})`);
            return;
        }
        switch (event.type) {
            case 'AGENT_START':
                // Guard: ignore events that arrived just after a Stop action (in-flight race)
                if (this.lastStoppedAt && Date.now() - this.lastStoppedAt < 10000) break;
                this.activePhase = event.payload.phase_name;
                if (event.payload.agent_type) {
                    this.activeAgentTypes.add(event.payload.agent_type);
                    this.agentStatusPhase = event.payload.agent_type;
                }
                this.isAiWorking = true;
                this.agentStatusText = event.payload.display_title || event.payload.phase_name || 'Starting...';
                console.log(`🚀 Agent started: ${event.payload.phase_name} (agent_type: ${event.payload.agent_type}, active: [${[...this.activeAgentTypes].join(', ')}])`);
                break;

            case 'AGENT_COMPLETE':
                // Agent finished - remove from active set
                console.log(`✅ Agent complete: ${event.payload.phase_name} (agent_type: ${event.payload.agent_type}, active before: [${[...this.activeAgentTypes].join(', ')}])`);
                if (event.payload.agent_type) {
                    this.activeAgentTypes.delete(event.payload.agent_type);
                }
                this.activePhaseTitle = null;

                // Clear isAiWorking only when ALL agents are done
                if (this.activeAgentTypes.size === 0) {
                    this.isAiWorking = false;
                    this.agentStatusText = '';
                    this.agentStatusPhase = '';
                }

                // Trigger OID injection for frontend phases
                if (event.payload.agent_type === 'frontend') {
                    this.triggerOidInjection();
                }
                break;

            case 'PHASE_START':
                // New phase started (agent is working on a specific task)
                this.activePhaseTitle = event.payload.phase_title;
                this.agentStatusText = event.payload.phase_title || 'Working...';
                console.log(`🔵 Phase started: ${event.payload.phase_title}`);
                break;

            case 'PHASE_COMPLETE':
                // Phase finished
                console.log(`✅ Phase complete: ${event.payload.phase_title}`);
                // Don't clear activePhaseTitle here - wait for next PHASE_START
                break;

            case 'ACTIVITY':
                this.handleActivityUpdate(event.payload);
                // Guard: don't re-enable working state if we just stopped (in-flight events)
                if (event.payload.status === 'running') {
                    if (!this.lastStoppedAt || Date.now() - this.lastStoppedAt >= 10000) {
                        this.isAiWorking = true;
                    }
                    // Update status bar with current tool context
                    const toolLabel = event.payload.label || event.payload.tool || '';
                    const toolTitle = event.payload.title || '';
                    if (toolLabel && toolTitle) {
                        this.agentStatusText = `${toolLabel} ${toolTitle}`;
                    } else if (toolLabel) {
                        this.agentStatusText = toolLabel;
                    }
                    if (event.payload.agent_type) {
                        this.agentStatusPhase = event.payload.agent_type;
                    }
                }
                break;

            case 'AI_TOKEN': {
                // Streaming token: accumulate into a streaming message bubble
                const { message_id, token, agent_type } = event.payload;
                if (!message_id) break;

                const existing_stream = this.streamingMessages.get(message_id);
                if (existing_stream) {
                    existing_stream.content += token;
                } else {
                    // First token for this message — create the streaming bubble.
                    // Orchestrator messages start as "thinking" (ThinkingBubble shimmer)
                    // and are un-marked when AI_TOKEN_END arrives (status/response)
                    // or kept as thinking when AI_THINKING_END arrives.
                    const msgId = crypto.randomUUID();
                    const isOrchestratorStream = agent_type === 'orchestrator';
                    this.streamingMessages.set(message_id, {
                        id: msgId,
                        content: token,
                        agentType: agent_type,
                    });
                    // Add a placeholder message that we'll update via the map
                    this.addMessage({
                        id: msgId,
                        sender: 'agent',
                        content: token,
                        agentType: agent_type,
                        created_at: new Date().toISOString(),
                        isStreaming: true,
                        isThinking: isOrchestratorStream,
                        streamMessageId: message_id,
                    });
                }

                // Update the message in the messages array with accumulated content
                const stream = this.streamingMessages.get(message_id);
                if (stream) {
                    const msgIdx = this.messages.findIndex(m => m.id === stream.id);
                    if (msgIdx !== -1) {
                        this.messages[msgIdx] = {
                            ...this.messages[msgIdx],
                            content: stream.content,
                        };
                    }
                }
                break;
            }

            case 'AI_TOKEN_END': {
                // Streaming done for a status/response message — finalize and clear thinking flag.
                // (True thinking messages receive AI_THINKING_END instead, which keeps isThinking=true)
                const endMsgId = event.payload.message_id;
                const streamData = this.streamingMessages.get(endMsgId);
                if (streamData) {
                    const msgIdx = this.messages.findIndex(m => m.id === streamData.id);
                    if (msgIdx !== -1) {
                        this.messages[msgIdx] = {
                            ...this.messages[msgIdx],
                            content: streamData.content,
                            isStreaming: false,
                            isThinking: false,
                        };
                    }
                    this.streamingMessages.delete(endMsgId);
                }
                break;
            }

            case 'AI_THINKING_END': {
                // LLM was "thinking" before a tool call — mark as collapsed thinking
                const thinkMsgId = event.payload.message_id;
                const thinkStream = this.streamingMessages.get(thinkMsgId);
                if (thinkStream) {
                    const msgIdx = this.messages.findIndex(m => m.id === thinkStream.id);
                    if (msgIdx !== -1) {
                        this.messages[msgIdx] = {
                            ...this.messages[msgIdx],
                            content: thinkStream.content,
                            isStreaming: false,
                            isThinking: true,
                        };
                    }
                    this.streamingMessages.delete(thinkMsgId);
                }
                break;
            }

            case 'AI_MESSAGE':
                if (event.payload.audience === 'user') {
                    // If this message was already streamed via AI_TOKEN, skip adding a duplicate.
                    // The streamed version is already in messages[].
                    const streamedMsgId = (event.payload as any).message_id;
                    if (streamedMsgId && this.messages.some(m => (m as any).streamMessageId === streamedMsgId)) {
                        // Already streamed — finalize the message.
                        // Must clear isThinking here because AI_TOKEN marks orchestrator messages as
                        // isThinking=true, and AI_MESSAGE arrives BEFORE AI_TOKEN_END in the backend
                        // event order. Without clearing isThinking, status/response messages would
                        // render as collapsed ThinkingBubble instead of normal message bubbles.
                        const streamData = this.streamingMessages.get(streamedMsgId);
                        if (streamData) {
                            const msgIdx = this.messages.findIndex(m => m.id === streamData.id);
                            if (msgIdx !== -1) {
                                this.messages[msgIdx] = {
                                    ...this.messages[msgIdx],
                                    content: normalizeContent(event.payload.content),  // use final content
                                    isStreaming: false,
                                    isThinking: false,
                                };
                            }
                            this.streamingMessages.delete(streamedMsgId);
                        }
                        break;
                    }

                    // Deduplicate: hydrateFromServer() may have already loaded
                    // this message from DB. Skip if same sender+content exists.
                    const aiContent = normalizeContent(event.payload.content);
                    const isDuplicateAI = this.messages.some(
                        m => m.sender === 'agent' && m.content === aiContent
                    );
                    if (!isDuplicateAI) {
                        this.addMessage({
                            id: crypto.randomUUID(),
                            sender: 'agent',
                            content: aiContent,
                            agentType: event.payload.agent_type,
                            created_at: new Date().toISOString()
                        });
                    }
                } else {
                    console.debug('[Internal Agent Message]', event.payload.agent_type, ':', normalizeContent(event.payload.content).slice(0, 100));
                }
                break;

            case 'USER_MESSAGE': {
                // Initial user message from workspace setup (SSE event).
                // Deduplicate: hydrateFromServer() may have already loaded this
                // message from DB. Skip if same sender+content already exists.
                const umContent = normalizeContent(event.payload.content);
                const isDuplicateUM = this.messages.some(
                    m => m.sender === 'user' && m.content === umContent
                );
                if (!isDuplicateUM) {
                    this.addMessage({
                        id: crypto.randomUUID(),
                        sender: 'user',
                        content: umContent,
                        attachments: event.payload.attachments,
                        created_at: new Date().toISOString()
                    });
                }
                break;
            }

            case 'TOKEN_USAGE':
                // Track token usage for cost display
                console.log(`[TokenUsage] model=${event.payload.model} agent=${event.payload.agent} in=${event.payload.input_tokens} out=${event.payload.output_tokens} (reasoning=${event.payload.reasoning_tokens || 0})`);
                this.totalInputTokens += event.payload.input_tokens || 0;
                this.totalOutputTokens += event.payload.output_tokens || 0;
                this.totalCacheReadTokens += event.payload.cache_read_tokens || 0;
                this.totalReasoningTokens += event.payload.reasoning_tokens || 0;
                if (event.payload.model) {
                    this.modelName = event.payload.model;
                }
                break;

            case 'TOKEN_BUDGET_WARNING':
                this.budgetWarning = event.payload.warning || `${event.payload.budget.budget_percentage.toFixed(0)}% of budget used`;
                break;

            case 'CREDIT_EXHAUSTED':
                console.warn(`[Billing] Credit exhausted: ${event.payload.message}`);
                this.isAiWorking = false;
                this.budgetWarning = event.payload.message || 'AI usage limit reached.';
                // Notify BillingStore (dynamic import avoids circular dep)
                import('@/stores/BillingStore').then(({ billingStore }) => {
                    billingStore.setCreditExhausted(true);
                    billingStore.fetchStatus();
                }).catch(() => { });
                break;

            case 'STATUS':
                // Update AI working state
                if (event.payload.status === 'idle') {
                    this.isAiWorking = false;
                    this.agentStatusText = '';
                    this.agentStatusPhase = '';
                } else if (event.payload.status === 'working') {
                    this.isAiWorking = true;
                    if ((event.payload as any).message) {
                        this.agentStatusText = (event.payload as any).message;
                    }
                    if ((event.payload as any).agent_type) {
                        this.agentStatusPhase = (event.payload as any).agent_type;
                    }
                }
                break;

            case 'ERROR': {
                // Log errors and stop working state
                const errorCode = event.payload.error_code || '';
                const rawError = event.payload.error || 'An unknown error occurred';

                // Differentiate error messages by error code per spec
                let errorMessage = rawError;
                let autoClearMs = 30000;
                switch (errorCode) {
                    case 'AGENT_TIMEOUT':
                        errorMessage = 'Session timed out. Progress saved — send "continue" to resume.';
                        break;
                    case 'AUTH_ERROR':
                        errorMessage = 'API key issue, check settings.';
                        break;
                    case 'RATE_LIMIT':
                        errorMessage = 'Model rate limited, resuming shortly…';
                        autoClearMs = 10000; // Auto-clear faster for rate limits
                        break;
                    case 'SERVICE_UNAVAILABLE':
                        errorMessage = 'AI provider temporarily unavailable, session paused.';
                        break;
                }

                // USER_STOPPED is an expected user action, not an error.
                // Don't show it as a red error banner — just silently acknowledge.
                if (errorCode === 'USER_STOPPED') {
                    console.log('Agent stopped by user');
                    this.isAiWorking = false;
                    break;
                }

                console.error('Agent error:', errorMessage, `(code: ${errorCode})`);
                this.isAiWorking = false;
                this.lastError = {
                    message: errorMessage,
                    timestamp: new Date()
                };
                // Auto-clear after timeout
                setTimeout(() => {
                    runInAction(() => {
                        if (this.lastError?.message === errorMessage) {
                            this.lastError = null;
                        }
                    });
                }, autoClearMs);
                break;
            }

            case 'THOUGHT': {
                // Display agent reasoning in timeline
                const thoughtId = `thought-${Math.random().toString(36).substr(2, 9)}`;
                this.activities.set(thoughtId, {
                    id: thoughtId,
                    project_id: this.rootStore.projectStore.project?.id || 'unknown',
                    phase_name: this.activePhase || "General",
                    phase_title: "Reasoning",
                    thread_id: event.thread_id,
                    agent_type: 'orchestrator',
                    activity_type: 'think',
                    label: 'Thinking',
                    title: event.payload.thought,
                    status: 'complete',
                    created_at: new Date().toISOString(),
                    is_retry_group: false,
                    retry_details: []
                });
                break;
            }

            case 'CLARIFICATION_NEEDED':
                // Agent needs user input - show modal
                this.pendingClarification = {
                    threadId: event.payload.thread_id,
                    question: event.payload.question,
                    options: event.payload.options || []
                };
                this.isAiWorking = false;  // Agent is paused waiting for input
                break;

            case 'LOOP_DETECTED':
                // Agent stuck in loop (same tool + same args 3×)
                console.warn('Agent loop detected:', event.payload);
                this.isAiWorking = false;
                this.lastError = {
                    message: 'Agent stuck in a loop — click Retry or send a new message.',
                    timestamp: new Date()
                };
                break;
        }
    }

    // Handle user's answer to clarification
    async answerClarification(answer: string) {
        if (!this.pendingClarification) return;

        const threadId = this.pendingClarification.threadId;
        const projectId = this.rootStore.projectStore.project?.id;

        // Add user's answer as a message in the chat
        this.addMessage({
            id: crypto.randomUUID(),
            sender: 'user',
            content: answer,
            created_at: new Date().toISOString()
        });

        // Clear the pending clarification
        this.pendingClarification = null;
        this.isAiWorking = true;  // Agent will resume processing

        // Call backend resume endpoint
        if (projectId && threadId) {
            try {
                const response = await fetch(
                    `${API_URL}/api/agents/resume/`,
                    {
                        method: 'POST',
                        credentials: 'include',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                            thread_id: threadId,
                            project_id: projectId,
                            answer
                        })
                    }
                );

                if (!response.ok) {
                    console.error('Failed to resume agent:', response.status);
                    this.isAiWorking = false;
                }
                // Response handling is done via SSE events
                // (CLARIFICATION_NEEDED for follow-up questions, AI_MESSAGE for response)
            } catch (e) {
                console.error('Error resuming agent:', e);
                this.isAiWorking = false;
            }
        }
    }

    dismissClarification() {
        this.pendingClarification = null;
    }

    clearError() {
        this.lastError = null;
    }

    async stopAgent() {
        const projectId = this.rootStore.projectStore.project?.id;
        if (!projectId) return;

        // Optimistically clear working state immediately so the UI responds
        // before the API call completes. The 10s stop guard prevents
        // in-flight SSE events from flipping isAiWorking back to true.
        this.isAiWorking = false;
        this.activeAgentTypes.clear();
        this.lastStoppedAt = Date.now();

        // Mark any in-progress activities as complete so "Running" spinners stop.
        this.activities.forEach(activity => {
            if (activity.status === 'running') {
                activity.status = 'complete';
            }
        });

        try {
            const response = await fetch(
                `${API_URL}/api/agents/projects/${projectId}/stop/`,
                {
                    method: 'POST',
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                }
            );
            if (!response.ok) {
                console.error('Failed to stop agent:', response.status);
            }
        } catch (e) {
            console.error('Error stopping agent:', e);
        }
    }

    // Trigger OID injection after frontend phase completes
    private async triggerOidInjection(): Promise<void> {
        const engine = getEditorEngineInstance();
        if (!engine?.codeManager) {
            console.warn('[OID Injection] Editor engine not ready, skipping');
            return;
        }

        console.log('[OID Injection] Frontend phase complete, reloading files to inject OIDs...');

        try {
            // Reload all files - CodeManager.loadFiles() already has OID injection built-in
            await engine.codeManager.loadFiles();
            console.log('[OID Injection] Complete - files now have data-dev-id attributes');
        } catch (error) {
            console.error('[OID Injection] Failed:', error);
        }
    }

    handleActivityUpdate(payload: any) {
        const existing = this.activities.get(payload.id);

        if (existing) {
            // Update existing activity
            if (payload.status) existing.status = payload.status;
            if (payload.label !== undefined) existing.label = payload.label; // ✅ FIX: Update label (Creating → Created)
            if (payload.icon !== undefined) existing.icon = payload.icon;   // ✅ FIX: Update icon
            if (payload.output_preview) existing.result = payload.output_preview;
            if (payload.error) existing.result = `Error: ${payload.error}`;

            // P7-07: Accumulate retry details when this is a retry attempt
            if (payload.is_retry && payload.retry_attempt > 0) {
                existing.retry_details.push({
                    attempt: payload.retry_attempt,
                    output: payload.output_preview || undefined,
                    error: payload.error || undefined,
                    timestamp: payload.timestamp || Date.now() / 1000
                });
            }

            // Update retry state fields
            if (payload.is_retry !== undefined) existing.is_retry = payload.is_retry;
            if (payload.retry_attempt !== undefined) existing.retry_attempt = payload.retry_attempt;
            if (payload.try_reason !== undefined) existing.try_reason = payload.try_reason;
        } else {
            // Create new activity
            const newActivity: AgentActivity = {
                id: payload.id,
                project_id: this.rootStore.projectStore.project?.id || 'unknown',

                // ✅ FIX: Use phase_name from payload (supports concurrent phases)
                phase_name: payload.phase_name || this.activePhase || "General",
                phase_title: payload.phase_title || this.activePhaseTitle || "Processing",
                thread_id: payload.thread_id || "default",

                agent_type: payload.agent_type, // Added in Phase 8
                icon: payload.icon,             // Added for InlineActivity
                activity_type: payload.tool,
                label: payload.label || payload.tool,
                title: payload.title,
                status: payload.status || 'running',

                is_retry_group: payload.is_retry || false,
                retry_details: [],
                is_retry: payload.is_retry,
                retry_attempt: payload.retry_attempt,
                try_reason: payload.try_reason,

                run_id: payload.run_id,

                created_at: new Date().toISOString(),
                timestamp: payload.timestamp
            };

            // Special Handling: If it's a retry, try to find parent?
            // For now, we treat every tool call as a discrete activity unless grouped by ID.
            // The backend `is_retry_group` field logic suggests grouping.
            // Simplification: We blindly accept the backend's classification.

            this.activities.set(payload.id, newActivity);
        }
    }

    addMessage(msg: ChatMessage) {
        this.messages.push(msg);
    }

    // P7-03: Wire to backend API
    async addUserMessage(content: string) {
        const projectId = this.rootStore.projectStore.project?.id;

        // Optimistically add to UI
        const tempMsg: ChatMessage = {
            id: crypto.randomUUID(),
            sender: 'user',
            content,
            created_at: new Date().toISOString()
        };
        this.addMessage(tempMsg);

        // Optimistically show working state so stop button appears immediately
        this.isAiWorking = true;

        // Send to backend
        if (projectId) {
            try {
                const response = await fetch(
                    `${API_URL}/api/agents/projects/${projectId}/chat/`,
                    {
                        method: 'POST',
                        credentials: 'include',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({ content })
                    }
                );

                if (!response.ok) {
                    const errorData = await response.json().catch(() => ({}));
                    console.error('Failed to send message to backend:', response.status, errorData);

                    runInAction(() => {
                        this.isAiWorking = false;
                    });

                    if (response.status === 409) {
                        this.addMessage({
                            id: crypto.randomUUID(),
                            sender: 'agent',
                            content: 'The agent is still processing a previous request. Please wait for it to finish.',
                            created_at: new Date().toISOString()
                        });
                    } else if (response.status === 423) {
                        this.addMessage({
                            id: crypto.randomUUID(),
                            sender: 'agent',
                            content: errorData.message || 'Agent is paused. Click "Resume Work" to continue.',
                            created_at: new Date().toISOString()
                        });
                    }
                }
            } catch (e) {
                console.error('Error sending message:', e);
                runInAction(() => {
                    this.isAiWorking = false;
                });
            }
        }
    }

    /**
     * Send a user message with image attachments (multipart/form-data).
     * Optimistic UI shows blob preview URLs while upload is in progress.
     */
    async addUserMessageWithImages(content: string, images: File[]) {
        const projectId = this.rootStore.projectStore.project?.id;

        // Build optimistic attachments with blob preview URLs
        const optimisticAttachments = images.map(file => ({
            filename: file.name,
            mime_type: file.type,
            file_size: file.size,
            previewUrl: URL.createObjectURL(file),
        }));

        // Optimistically add to UI
        const tempMsg: ChatMessage = {
            id: crypto.randomUUID(),
            sender: 'user',
            content,
            attachments: optimisticAttachments,
            created_at: new Date().toISOString()
        };
        this.addMessage(tempMsg);
        this.isAiWorking = true;

        if (projectId) {
            try {
                const formData = new FormData();
                formData.append('content', content);
                for (const image of images) {
                    formData.append('images', image);
                }

                const response = await fetch(
                    `${API_URL}/api/agents/projects/${projectId}/chat/`,
                    {
                        method: 'POST',
                        credentials: 'include',
                        // No Content-Type header — browser sets multipart boundary
                        body: formData,
                    }
                );

                if (!response.ok) {
                    const errorData = await response.json().catch(() => ({}));
                    console.error('Failed to send message with images:', response.status, errorData);

                    runInAction(() => {
                        this.isAiWorking = false;
                    });

                    if (response.status === 409) {
                        this.addMessage({
                            id: crypto.randomUUID(),
                            sender: 'agent',
                            content: 'The agent is still processing a previous request. Please wait for it to finish.',
                            created_at: new Date().toISOString()
                        });
                    } else if (response.status === 423) {
                        this.addMessage({
                            id: crypto.randomUUID(),
                            sender: 'agent',
                            content: errorData.message || 'Agent is paused. Click "Resume Work" to continue.',
                            created_at: new Date().toISOString()
                        });
                    }
                }
            } catch (e) {
                console.error('Error sending message with images:', e);
                runInAction(() => {
                    this.isAiWorking = false;
                });
            }
            // Note: blob URLs are NOT revoked here — the optimistic message still
            // displays them in the chat timeline. They are cleaned up when
            // loadHistory() replaces all messages on page reload/hydration.
        }
    }

    // P7-03 continued: Hydrate from server on page load
    async hydrateFromServer(projectId: string) {
        try {
            const response = await fetch(
                `${API_URL}/api/agents/projects/${projectId}/chat-history/`,
                {
                    credentials: 'include',
                    headers: {
                        'Content-Type': 'application/json',
                    }
                }
            );

            if (response.ok) {
                const data = await response.json();
                this.loadHistory(
                    data.activities || [],
                    data.messages || [],
                    data.clarifications || []
                );

                // Hydrate token usage from DB aggregates (survives page reload)
                if (data.token_usage) {
                    runInAction(() => {
                        this.totalInputTokens = data.token_usage.total_input || 0;
                        this.totalOutputTokens = data.token_usage.total_output || 0;
                        this.totalCacheReadTokens = data.token_usage.total_cache_read || 0;
                        this.totalReasoningTokens = data.token_usage.total_reasoning || 0;
                    });
                }

                console.log('✅ Hydrated chat history from server');
            } else {
                console.error('Failed to hydrate chat history:', response.status);
            }
        } catch (e) {
            console.error('Error hydrating chat history:', e);
        } finally {
            runInAction(() => {
                this.isHydrating = false;
            });
        }
    }

    // Hydration
    loadHistory(activities: AgentActivity[], messages: ChatMessage[], requests: ClarificationRequest[]) {
        runInAction(() => {
            this.activities.clear();
            this.messages = [];
            this.clarificationRequests.clear();

            activities.forEach(a => this.activities.set(String(a.id), a));

            // Filter out internal sub-agent reports (legacy data saved before the
            // audience='user' gate was added to callbacks.py). These are phase
            // completion reports that start with markdown headers like "# Phase".
            const internalReportPattern = /^#\s+(Phase|Visual Design|Tasks Completed)/m;
            messages.forEach(m => {
                if (m.sender === 'agent' && internalReportPattern.test(m.content)) {
                    return; // skip internal report
                }
                this.messages.push(m);
            });

            requests.forEach(r => this.clarificationRequests.set(String(r.id), r));
        });
    }

    // =========================================================================
    // Pause/Resume Control
    // =========================================================================

    async checkAgentStatus() {
        const projectId = this.rootStore.projectStore.project?.id;
        if (!projectId) return;

        try {
            const response = await fetch(
                `${API_URL}/api/agents/projects/${projectId}/agent/status/`,
                {
                    credentials: 'include',
                    headers: {
                        'Content-Type': 'application/json',
                    }
                }
            );

            if (response.ok) {
                const data = await response.json();
                runInAction(() => {
                    this.isAgentPaused = data.paused || false;
                    this.pausedReason = data.paused_reason || null;
                });
            }
        } catch (e) {
            console.error('Failed to check agent status:', e);
        }
    }

    async resumeAgent() {
        const projectId = this.rootStore.projectStore.project?.id;
        if (!projectId) return;

        try {
            const response = await fetch(
                `${API_URL}/api/agents/projects/${projectId}/agent/resume/`,
                {
                    method: 'POST',
                    credentials: 'include',
                    headers: {
                        'Content-Type': 'application/json',
                    }
                }
            );

            if (response.ok) {
                runInAction(() => {
                    this.isAgentPaused = false;
                    this.pausedReason = null;
                    this.isAiWorking = true;  // Optimistically show working state while agent starts
                });
                console.log('✅ Agent work resumed');
            } else {
                const data = await response.json();
                console.error('Failed to resume agent:', data.error);
            }
        } catch (e) {
            console.error('Failed to resume agent:', e);
        }
    }

    // =========================================================================
    // Navigation
    // =========================================================================

    /** Navigate away. Shows confirmation modal if agent is actively working. */
    requestNavigation(url: string) {
        if (this.isAiWorking) {
            // Agent is running — show leave confirmation modal
            this.leaveTargetUrl = url;
            this.leaveCallback = () => { this.pendingNavigationUrl = url; };
            this.showLeaveModal = true;
        } else {
            // No agent running — navigate immediately
            this.pendingNavigationUrl = url;
        }
    }

    /** Generic leave gate — shows confirmation if agent is working, otherwise runs callback immediately. */
    requestLeave(callback: () => void) {
        if (this.isAiWorking) {
            this.leaveCallback = callback;
            this.showLeaveModal = true;
        } else {
            callback();
        }
    }

    /** User confirmed they want to leave while agent is running. */
    confirmLeave() {
        const cb = this.leaveCallback;
        this.showLeaveModal = false;
        this.leaveTargetUrl = null;
        this.leaveCallback = null;
        if (cb) cb();
    }

    /** User cancelled the leave — stay on page. */
    cancelLeave() {
        this.showLeaveModal = false;
        this.leaveTargetUrl = null;
        this.leaveCallback = null;
    }

    clearPendingNavigation() {
        this.pendingNavigationUrl = null;
    }

    async pauseAgent(reason: string = 'user_manual') {
        const projectId = this.rootStore.projectStore.project?.id;
        if (!projectId) return;

        try {
            const response = await fetch(
                `${API_URL}/api/agents/projects/${projectId}/agent/pause/`,
                {
                    method: 'POST',
                    credentials: 'include',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ reason })
                }
            );

            if (response.ok) {
                runInAction(() => {
                    this.isAgentPaused = true;
                    this.pausedReason = reason;
                });
                console.log('⏸️ Agent work paused');
            } else {
                const data = await response.json();
                console.error('Failed to pause agent:', data.error);
            }
        } catch (e) {
            console.error('Failed to pause agent:', e);
        }
    }
}
