import api from '@/libs/axios';
import type { GithubConnection, GithubRepo, ProjectRepoLink } from '@deverse/contracts';

export interface LinkRepoInput {
    create_new?: boolean;
    repo_full_name?: string;
    new_repo_name?: string;
    new_repo_private?: boolean;
    confirm_overwrite?: boolean;
}

const repoPath = (projectId: string) => `/api/github/projects/${projectId}/github-repo`;

export class GithubApi {
    getConnection(): Promise<GithubConnection> {
        return api.get('/api/github/connection/').then((r) => r.data);
    }

    listRepos(): Promise<GithubRepo[]> {
        return api.get('/api/github/repos/').then((r) => r.data);
    }

    getProjectRepo(projectId: string): Promise<ProjectRepoLink> {
        return api.get(`${repoPath(projectId)}/`).then((r) => r.data);
    }

    linkRepo(projectId: string, payload: LinkRepoInput): Promise<ProjectRepoLink> {
        return api.post(`${repoPath(projectId)}/`, payload).then((r) => r.data);
    }

    setAutoPush(projectId: string, autoPush: boolean): Promise<ProjectRepoLink> {
        return api.put(`${repoPath(projectId)}/`, { auto_push: autoPush }).then((r) => r.data);
    }

    push(projectId: string): Promise<void> {
        return api.post(`${repoPath(projectId)}/push/`).then(() => undefined);
    }

    unlink(projectId: string): Promise<void> {
        return api.delete(`${repoPath(projectId)}/`).then(() => undefined);
    }
}

export const githubApi = new GithubApi();
