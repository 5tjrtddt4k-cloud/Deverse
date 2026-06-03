// Version Control types — matches backend API response shapes

export interface Commit {
    hash: string;
    message: string;
    date: string; // ISO 8601
    author: string;
    files_changed_count: number;
    pushed_to_github: boolean;
}

export interface UncommittedFile {
    status: string; // "M", "A", "D", "??"
    path: string;
}

export interface CommitFile {
    status: string; // "A" (added), "M" (modified), "D" (deleted)
    path: string;
}

export interface RepoStatus {
    exists: boolean;
    branch: string;
    all_pushed: boolean;
    unpushed_count: number;
    github_url: string | null;
    commits: Commit[];
    uncommitted_changes: {
        count: number;
        files: UncommittedFile[];
    };
}

export interface VersionControlResponse {
    repos: Record<string, RepoStatus>;
    project_type: string;
}

export interface CommitFilesResponse {
    hash: string;
    files: CommitFile[];
}
