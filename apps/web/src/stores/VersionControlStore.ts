import { makeAutoObservable, runInAction } from 'mobx';
import type { RootStore } from './RootStore';
import type {
    RepoStatus,
    CommitFile,
    NewCommitEventData,
    PushCompleteEventData,
    PushFailedEventData,
} from '@deverse/contracts';
import { versionControlApi } from '@/lib/api/VersionControlApi';

export class VersionControlStore {
    rootStore: RootStore;

    // Data per repo
    repos: Record<string, RepoStatus> = {};
    projectType: string = '';

    // UI state
    activeTab: 'history' | 'changes' = 'history';
    expandedCommits: Set<string> = new Set();
    commitFiles: Map<string, CommitFile[]> = new Map();
    isLoading: boolean = false;
    isLoadingFiles: boolean = false;

    constructor(rootStore: RootStore) {
        this.rootStore = rootStore;
        makeAutoObservable(this, {
            commitFiles: false, // Map doesn't need deep observability
        });
    }

    // === Computed ===

    get repoNames(): string[] {
        return Object.keys(this.repos).filter(
            (name) => this.repos[name]?.exists !== false
        );
    }

    get totalUncommittedCount(): number {
        return this.repoNames.reduce(
            (sum, name) => sum + (this.repos[name]?.uncommitted_changes?.count || 0),
            0
        );
    }

    get hasMultipleRepos(): boolean {
        return this.repoNames.length > 1;
    }

    // === Actions ===

    setActiveTab(tab: 'history' | 'changes') {
        this.activeTab = tab;
    }

    toggleCommitExpansion(commitHash: string) {
        if (this.expandedCommits.has(commitHash)) {
            this.expandedCommits.delete(commitHash);
        } else {
            this.expandedCommits.add(commitHash);
        }
    }

    async fetchVersionControl(projectId: string) {
        this.isLoading = true;
        try {
            const data = await versionControlApi.getStatus(projectId);
            runInAction(() => {
                this.repos = data.repos;
                this.projectType = data.project_type;
            });
        } catch (e) {
            console.error('[VersionControl] Failed to fetch:', e);
        } finally {
            runInAction(() => {
                this.isLoading = false;
            });
        }
    }

    async fetchCommitFiles(projectId: string, commitHash: string, repo: string) {
        if (this.commitFiles.has(commitHash)) return; // cached
        this.isLoadingFiles = true;
        try {
            const data = await versionControlApi.getCommitFiles(projectId, commitHash, repo);
            runInAction(() => {
                this.commitFiles.set(commitHash, data.files);
            });
        } catch (e) {
            console.error('[VersionControl] Failed to fetch commit files:', e);
        } finally {
            runInAction(() => {
                this.isLoadingFiles = false;
            });
        }
    }

    async retryPush(projectId: string, repo: string): Promise<boolean> {
        try {
            await versionControlApi.retryPush(projectId, repo);
            await this.fetchVersionControl(projectId); // refresh after push
            return true;
        } catch (e) {
            console.error('[VersionControl] Retry push failed:', e);
            return false;
        }
    }

    // === SSE Event Handlers ===

    handleNewCommit(_data: NewCommitEventData) {
        // Refresh full version control data to get accurate state
        const projectId = this.rootStore.chatStore.currentProjectId;
        if (projectId) {
            this.fetchVersionControl(projectId);
        }
    }

    handlePushComplete(data: PushCompleteEventData) {
        const repo = this.repos[data.repo];
        if (repo) {
            runInAction(() => {
                repo.all_pushed = true;
                repo.unpushed_count = 0;
            });
        }
    }

    handlePushFailed(data: PushFailedEventData) {
        const repo = this.repos[data.repo];
        if (repo) {
            runInAction(() => {
                repo.all_pushed = false;
            });
        }
        console.warn(`[VersionControl] Push failed for ${data.repo}: ${data.error}`);
    }

    // Reset when switching projects
    reset() {
        this.repos = {};
        this.projectType = '';
        this.expandedCommits.clear();
        this.commitFiles.clear();
        this.isLoading = false;
        this.isLoadingFiles = false;
    }
}
