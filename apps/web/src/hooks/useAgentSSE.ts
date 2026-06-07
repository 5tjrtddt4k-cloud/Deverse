import { useEffect, useRef, useCallback } from 'react';
import { useStores } from '@/stores/StoreProvider';
import { useSSEToken } from './useSSEToken';
import { API_URL } from '@/config/env';
import {
    ActivityEventData,
    AIMessageEventData,
    AgentStartEventData,
    AgentCompleteEventData,
    PhaseStartEventData,
    PhaseCompleteEventData,
    TokenUsageEventData,
    StatusEventData,
    ErrorEventData,
    ClarificationEventData,
    CreditExhaustedEventData,
    NewCommitEventData,
    PushCompleteEventData,
    PushFailedEventData,
    UserPushCompleteEventData,
    UserPushFailedEventData,
} from '@deverse/contracts';
import { toast } from 'sonner';

// Exponential backoff configuration
const MAX_RETRIES = 5;
const RETRY_DELAYS = [1000, 2000, 4000, 8000, 16000]; // ms

export function useAgentSSE(projectId: string) {
    const { chatStore } = useStores();
    const eventSourceRef = useRef<EventSource | null>(null);
    const retryCountRef = useRef(0);
    const retryTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    // Version counter: prevents stale connect() calls (from React Strict Mode,
    // re-renders, or cleanup races) from creating zombie EventSources.
    // Each connect() captures the current version; after any async gap it checks
    // whether it's still current before proceeding.
    const connectVersionRef = useRef(0);
    // Track last event ID for replay on reconnect
    const lastEventIdRef = useRef<string | null>(null);

    const { getSSEToken } = useSSEToken();

    const connect = useCallback(async () => {
        if (!projectId) return;

        // Bump version — any in-flight connect() with an older version will abort
        const version = ++connectVersionRef.current;

        // Clear any pending retry
        if (retryTimeoutRef.current) {
            clearTimeout(retryTimeoutRef.current);
            retryTimeoutRef.current = null;
        }

        // Close existing connection
        if (eventSourceRef.current) {
            eventSourceRef.current.close();
            eventSourceRef.current = null;
        }

        // Get short-lived SSE token
        let token: string | null = null;
        try {
            token = await getSSEToken();
        } catch (e) {
            console.error('Failed to get SSE token, aborting connection attempt', e);
            return;
        }

        // After async gap: check if this connect() is still current.
        // If cleanup or another connect() bumped the version, abort.
        if (version !== connectVersionRef.current) return;

        // Connect to SSE endpoint with thread-specific subscription
        const baseUrl = `${API_URL}/api/agents/stream/`;
        const params = new URLSearchParams();
        if (token) params.append('token', token);
        if (projectId) params.append('project_id', projectId);
        if (lastEventIdRef.current) params.append('last_event_id', lastEventIdRef.current);
        const url = params.toString() ? `${baseUrl}?${params.toString()}` : baseUrl;

        console.log(`[SSE] Connecting for project ${projectId} (attempt ${retryCountRef.current + 1})`);
        const es = new EventSource(url, { withCredentials: true });
        eventSourceRef.current = es;

        // Connection Open
        es.onopen = () => {
            console.log('[SSE] Connection opened');
            retryCountRef.current = 0;
        };

        // Server-confirmed connection
        es.addEventListener('CONNECTED', () => {
            console.log('[SSE] Connected (server confirmed)');
            chatStore.setConnectionStatus(true);
            // Re-check agent pause state on every (re)connect.
            // If the server restarted while we were connected, the agent may have been
            // paused by mark_crashed_projects_as_paused() but the frontend doesn't know
            // until it asks. This ensures the "Server was restarted" banner appears
            // reliably on reconnect without requiring a page refresh.
            chatStore.checkAgentStatus();
        });

        // Connection Error - with exponential backoff
        es.onerror = (err) => {
            console.error('[SSE] Stream error:', err);
            chatStore.setConnectionStatus(false);
            es.close();

            if (retryCountRef.current < MAX_RETRIES) {
                const delay = RETRY_DELAYS[retryCountRef.current] || RETRY_DELAYS[RETRY_DELAYS.length - 1];
                console.log(`[SSE] Reconnecting in ${delay}ms... (attempt ${retryCountRef.current + 1}/${MAX_RETRIES})`);

                retryTimeoutRef.current = setTimeout(() => {
                    retryCountRef.current++;
                    connect();
                }, delay);
            } else {
                console.error('[SSE] Max retries reached. Please refresh the page.');
            }
        };

        // Heartbeat Logic (Zombie Connection Detection)
        const HEARTBEAT_TIMEOUT = 45000; // 45 seconds
        const heartbeatTimeoutRef = { current: null as NodeJS.Timeout | null };

        const resetHeartbeat = () => {
            if (heartbeatTimeoutRef.current) clearTimeout(heartbeatTimeoutRef.current);
            heartbeatTimeoutRef.current = setTimeout(() => {
                console.warn('[SSE] Heartbeat timeout - reconnecting...');
                es.close();
                if (retryCountRef.current < MAX_RETRIES) {
                    retryCountRef.current++;
                    connect();
                }
            }, HEARTBEAT_TIMEOUT);
        };

        // Start initial heartbeat timer
        resetHeartbeat();

        // Listen for HEARTBEAT events
        es.addEventListener('HEARTBEAT', (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.timestamp) {
                    console.debug('[SSE] Heartbeat:', data.timestamp);
                    chatStore.handleHeartbeat(data.timestamp);
                }
                resetHeartbeat();
            } catch (e) {
                resetHeartbeat(); // Still counts as activity
            }
        });

        // Track last event ID for replay on reconnect
        const trackEventId = (e: MessageEvent) => {
            if (e.lastEventId) {
                lastEventIdRef.current = e.lastEventId;
            }
        };

        // Any other message also counts as activity
        es.addEventListener('message', (e) => {
            resetHeartbeat();
            trackEventId(e);
        });

        // Generic Message Handler
        es.onmessage = (event) => {
            trackEventId(event);
            try {
                const data = JSON.parse(event.data);
                console.log('[SSE] Raw Message:', data);
            } catch (e) {
                // Ignore parsing errors for pings/keepalives
            }
        };

        // Custom Event Listeners
        // ----------------------

        // 1. ACTIVITY (Tools running/completing)
        es.addEventListener('ACTIVITY', (e) => {
            resetHeartbeat();
            try {
                const payload = JSON.parse(e.data) as ActivityEventData;
                chatStore.handleEvent({
                    type: 'ACTIVITY',
                    thread_id: (payload as any).thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse ACTIVITY:', err);
            }
        });

        // 2. AGENT_START (Agent spawned → Activity Card)
        es.addEventListener('AGENT_START', (e) => {
            try {
                const payload = JSON.parse(e.data) as AgentStartEventData;
                chatStore.handleEvent({
                    type: 'AGENT_START',
                    thread_id: (payload as any).thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse AGENT_START:', err);
            }
        });

        // 2b. PHASE_START (Task started → Collapsible section)
        es.addEventListener('PHASE_START', (e) => {
            try {
                const payload = JSON.parse(e.data) as PhaseStartEventData;
                chatStore.handleEvent({
                    type: 'PHASE_START',
                    thread_id: (payload as any).thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse PHASE_START:', err);
            }
        });

        // 3. AI_MESSAGE (Text response — complete)
        es.addEventListener('AI_MESSAGE', (e) => {
            resetHeartbeat();
            try {
                const payload = JSON.parse(e.data) as AIMessageEventData;
                chatStore.handleEvent({
                    type: 'AI_MESSAGE',
                    thread_id: (payload as any).thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse AI_MESSAGE:', err);
            }
        });

        // 3c. AI_TOKEN (Streaming token chunk)
        es.addEventListener('AI_TOKEN', (e) => {
            resetHeartbeat();
            try {
                const payload = JSON.parse(e.data);
                chatStore.handleEvent({
                    type: 'AI_TOKEN',
                    thread_id: payload.thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse AI_TOKEN:', err);
            }
        });

        // 3d. AI_TOKEN_END (Streaming complete)
        es.addEventListener('AI_TOKEN_END', (e) => {
            try {
                const payload = JSON.parse(e.data);
                chatStore.handleEvent({
                    type: 'AI_TOKEN_END',
                    thread_id: payload.thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse AI_TOKEN_END:', err);
            }
        });

        // 3e. AI_THINKING_END (LLM thinking collapsed — pre-tool-call reasoning)
        es.addEventListener('AI_THINKING_END', (e) => {
            try {
                const payload = JSON.parse(e.data);
                chatStore.handleEvent({
                    type: 'AI_THINKING_END',
                    thread_id: payload.thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse AI_THINKING_END:', err);
            }
        });

        // 3b. USER_MESSAGE (Initial project description from workspace setup)
        es.addEventListener('USER_MESSAGE', (e) => {
            try {
                const payload = JSON.parse(e.data);
                console.log('[SSE] User message:', payload.content?.substring(0, 50));
                chatStore.handleEvent({
                    type: 'USER_MESSAGE',
                    thread_id: payload.thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse USER_MESSAGE:', err);
            }
        });

        // 4. CLARIFICATION_NEEDED (Agent needs user input)
        es.addEventListener('CLARIFICATION_NEEDED', (e) => {
            try {
                const payload = JSON.parse(e.data) as ClarificationEventData;
                console.log('[SSE] Clarification needed:', payload);
                chatStore.handleEvent({
                    type: 'CLARIFICATION_NEEDED',
                    thread_id: payload.thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse CLARIFICATION_NEEDED:', err);
            }
        });

        // 5. TOKEN_USAGE (Cost tracking)
        es.addEventListener('TOKEN_USAGE', (e) => {
            try {
                const payload = JSON.parse(e.data) as TokenUsageEventData;
                chatStore.handleEvent({
                    type: 'TOKEN_USAGE',
                    thread_id: (payload as any).thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse TOKEN_USAGE:', err);
            }
        });

        // 6. STATUS (Agent working/idle state)
        es.addEventListener('STATUS', (e) => {
            try {
                const payload = JSON.parse(e.data) as StatusEventData;
                chatStore.handleEvent({
                    type: 'STATUS',
                    thread_id: (payload as any).thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse STATUS:', err);
            }
        });

        // 7. ERROR (Agent errors)
        es.addEventListener('ERROR', (e) => {
            try {
                const payload = JSON.parse(e.data) as ErrorEventData;
                // USER_STOPPED is an expected user action, not an error
                if ((payload as any).error_code === 'USER_STOPPED') {
                    console.log('[SSE] Agent stopped by user');
                } else {
                    console.error('[SSE] Agent error:', payload.error || JSON.stringify(payload));
                }
                chatStore.handleEvent({
                    type: 'ERROR',
                    thread_id: (payload as any).thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse ERROR:', err);
            }
        });

        // 8. AGENT_COMPLETE (Agent finished)
        es.addEventListener('AGENT_COMPLETE', (e) => {
            try {
                const payload = JSON.parse(e.data) as AgentCompleteEventData;
                console.log('[SSE] Agent complete:', payload.phase_name, '| agent_type:', payload.agent_type);
                chatStore.handleEvent({
                    type: 'AGENT_COMPLETE',
                    thread_id: (payload as any).thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse AGENT_COMPLETE:', err);
            }
        });

        // 9. CREDIT_EXHAUSTED (Billing limit reached)
        es.addEventListener('CREDIT_EXHAUSTED', (e) => {
            try {
                const payload = JSON.parse(e.data) as CreditExhaustedEventData;
                console.warn('[SSE] Credit exhausted:', payload.message);
                chatStore.handleEvent({
                    type: 'CREDIT_EXHAUSTED',
                    thread_id: payload.thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse CREDIT_EXHAUSTED:', err);
            }
        });

        // 8b. PHASE_COMPLETE (Task finished → Section complete)
        es.addEventListener('PHASE_COMPLETE', (e) => {
            try {
                const payload = JSON.parse(e.data) as PhaseCompleteEventData;
                console.log('[SSE] Phase complete:', payload.phase_title);
                chatStore.handleEvent({
                    type: 'PHASE_COMPLETE',
                    thread_id: (payload as any).thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse PHASE_COMPLETE:', err);
            }
        });

        // 10. LOOP_DETECTED (Agent stuck in repetitive tool calls)
        es.addEventListener('LOOP_DETECTED', (e) => {
            resetHeartbeat();
            try {
                const payload = JSON.parse(e.data);
                console.warn('[SSE] Loop detected:', payload.tool, `(${payload.repeat_count}x)`);
                chatStore.handleEvent({
                    type: 'LOOP_DETECTED',
                    thread_id: payload.thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse LOOP_DETECTED:', err);
            }
        });

        // 11. AGENT_CONTEXT (Sub-agent context info)
        es.addEventListener('AGENT_CONTEXT', (e) => {
            try {
                const payload = JSON.parse(e.data);
                console.log('[SSE] Agent context:', payload.agent_type);
                chatStore.handleEvent({
                    type: 'AGENT_CONTEXT',
                    thread_id: payload.thread_id || 'default',
                    payload
                });
            } catch (err) {
                console.error('Failed to parse AGENT_CONTEXT:', err);
            }
        });

        // 12. NEW_COMMIT (Version control — new commit created)
        es.addEventListener('NEW_COMMIT', (e) => {
            try {
                const payload = JSON.parse(e.data) as NewCommitEventData;
                console.log('[SSE] New commit:', payload.repo, payload.message);
                chatStore.rootStore.versionControlStore.handleNewCommit(payload);
            } catch (err) {
                console.error('Failed to parse NEW_COMMIT:', err);
            }
        });

        // 13. PUSH_COMPLETE (Version control — push succeeded)
        es.addEventListener('PUSH_COMPLETE', (e) => {
            try {
                const payload = JSON.parse(e.data) as PushCompleteEventData;
                console.log('[SSE] Push complete:', payload.repo);
                chatStore.rootStore.versionControlStore.handlePushComplete(payload);
            } catch (err) {
                console.error('Failed to parse PUSH_COMPLETE:', err);
            }
        });

        // 14. PUSH_FAILED (Version control — push failed)
        es.addEventListener('PUSH_FAILED', (e) => {
            try {
                const payload = JSON.parse(e.data) as PushFailedEventData;
                console.warn('[SSE] Push failed:', payload.repo, payload.error);
                chatStore.rootStore.versionControlStore.handlePushFailed(payload);
            } catch (err) {
                console.error('Failed to parse PUSH_FAILED:', err);
            }
        });

        // 15. USER_PUSH_COMPLETE (GitHub Repo Sync succeeded)
        es.addEventListener('USER_PUSH_COMPLETE', (e) => {
            try {
                const payload = JSON.parse(e.data) as UserPushCompleteEventData;
                console.log('[SSE] User push complete:', payload.repo_full_name);
                toast.success(`Successfully pushed to GitHub: ${payload.repo_full_name}`);
                window.dispatchEvent(new CustomEvent('github-push-complete'));
            } catch (err) {
                console.error('Failed to parse USER_PUSH_COMPLETE:', err);
            }
        });

        // 16. USER_PUSH_FAILED (GitHub Repo Sync failed)
        es.addEventListener('USER_PUSH_FAILED', (e) => {
            try {
                const payload = JSON.parse(e.data) as UserPushFailedEventData;
                console.warn('[SSE] User push failed:', payload.error);
                toast.error(`GitHub push failed: ${payload.error}`);
                window.dispatchEvent(new CustomEvent('github-push-failed'));
            } catch (err) {
                console.error('Failed to parse USER_PUSH_FAILED:', err);
            }
        });

    }, [projectId, chatStore, getSSEToken]);

    // Store connect in a ref so the useEffect doesn't re-run when MobX
    // observer re-renders cause the callback reference to change.
    const connectRef = useRef(connect);
    connectRef.current = connect;

    useEffect(() => {
        connectRef.current();

        // Cleanup
        return () => {
            // Bump version to cancel any in-flight connect() that's still
            // awaiting getSSEToken(). Without this, a stale connect() could
            // create a zombie EventSource after cleanup runs.
            connectVersionRef.current++;

            if (retryTimeoutRef.current) {
                clearTimeout(retryTimeoutRef.current);
            }
            if (eventSourceRef.current) {
                console.log('[SSE] Closing Agent stream');
                eventSourceRef.current.close();
                eventSourceRef.current = null;
                chatStore.setConnectionStatus(false);
            }
        };
        // Only reconnect when projectId actually changes, not on every re-render
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [projectId]);

    // Expose connection state and manual reconnect
    return {
        connected: chatStore.isConnected,
        isConnecting: !chatStore.isConnected && retryCountRef.current > 0,
        reconnect: connect
    };
}
