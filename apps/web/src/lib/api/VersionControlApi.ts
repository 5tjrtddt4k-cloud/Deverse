import api from '@/libs/axios';
import type {
    VersionControlResponse,
    CommitFilesResponse,
    RetryPushResponse,
} from '@deverse/contracts';

const base = (id: string) => `/api/projects/${id}/version-control`;

export class VersionControlApi {
    getStatus(projectId: string): Promise<VersionControlResponse> {
        return api.get(`${base(projectId)}/`).then((r) => r.data);
    }

    getCommitFiles(projectId: string, commit: string, repo: string): Promise<CommitFilesResponse> {
        return api
            .get(`${base(projectId)}/commit-files/`, { params: { commit, repo } })
            .then((r) => r.data);
    }

    retryPush(projectId: string, repo: string): Promise<RetryPushResponse> {
        return api
            .post(`${base(projectId)}/retry-push/`, undefined, { params: { repo } })
            .then((r) => r.data);
    }
}

export const versionControlApi = new VersionControlApi();
