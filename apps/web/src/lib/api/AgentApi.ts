import api from '@/libs/axios';
import type { ChatHistory, AgentStatus } from '@deverse/contracts';

const base = (projectId: string) => `/api/agents/projects/${projectId}`;

export class AgentApi {
    sendChat(projectId: string, content: string) {
        return api.post(`${base(projectId)}/chat/`, { content });
    }

    sendChatWithImages(projectId: string, form: FormData) {
        return api.post(`${base(projectId)}/chat/`, form);
    }

    stop(projectId: string) {
        return api.post(`${base(projectId)}/stop/`);
    }

    resume(projectId: string, threadId: string, answer: string) {
        return api.post('/api/agents/resume/', {
            thread_id: threadId,
            project_id: projectId,
            answer,
        });
    }

    history(projectId: string): Promise<ChatHistory> {
        return api.get(`${base(projectId)}/chat-history/`).then((r) => r.data);
    }

    status(projectId: string): Promise<AgentStatus> {
        return api.get(`${base(projectId)}/agent/status/`).then((r) => r.data);
    }

    agentResume(projectId: string) {
        return api.post(`${base(projectId)}/agent/resume/`);
    }

    agentPause(projectId: string, reason = 'user_manual') {
        return api.post(`${base(projectId)}/agent/pause/`, { reason });
    }
}

export const agentApi = new AgentApi();
