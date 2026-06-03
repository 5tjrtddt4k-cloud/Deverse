'use client';

import { observer } from 'mobx-react-lite';
import { useVersionControlStore, useProjectStore } from '@/stores';
import { ChevronRightIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import type { RepoStatus } from '@/types/versionControl';

function formatRelativeDate(isoDate: string): string {
    const date = new Date(isoDate);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    return `${diffDay}d ago`;
}

const STATUS_COLORS: Record<string, string> = {
    A: 'text-green-400',
    M: 'text-amber-400',
    D: 'text-red-400',
};

interface RepoSectionProps {
    repoName: string;
    repo: RepoStatus;
}

const RepoSection = observer(({ repoName, repo }: RepoSectionProps) => {
    const vcStore = useVersionControlStore();
    const projectStore = useProjectStore();
    const projectId = projectStore.project?.id;

    const label = repoName.charAt(0).toUpperCase() + repoName.slice(1);
    const syncIcon = repo.all_pushed ? '\u2601\uFE0F' : '\u26A0\uFE0F';
    const syncLabel = repo.all_pushed ? 'Synced' : 'Not synced';

    return (
        <div className="border-b border-[#2a2a2a] last:border-b-0">
            {/* Repo header */}
            <div className="flex items-center justify-between px-3 py-2 bg-[#161616]">
                <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${repoName === 'backend' ? 'bg-blue-500' : 'bg-green-500'}`} />
                    <span className="text-zinc-200 text-[12px] font-medium">{label}</span>
                </div>
                <div className="flex items-center gap-2">
                    <span className="text-zinc-500 text-[10px]">{repo.branch}</span>
                    {repo.github_url && (
                        <span className="text-[10px]" title={syncLabel}>{syncIcon}</span>
                    )}
                </div>
            </div>

            {/* Push warning banner */}
            {!repo.all_pushed && repo.github_url && repo.unpushed_count > 0 && (
                <div className="mx-3 mt-2 mb-1 px-2 py-1.5 bg-amber-900/20 border border-amber-700/30 rounded text-[11px] text-amber-300 flex items-center justify-between">
                    <span>{repo.unpushed_count} unpushed commit{repo.unpushed_count > 1 ? 's' : ''}</span>
                    <button
                        onClick={() => projectId && vcStore.retryPush(projectId, repoName)}
                        className="text-amber-200 hover:text-white flex items-center gap-1"
                    >
                        <ArrowPathIcon className="w-3 h-3" />
                        Push
                    </button>
                </div>
            )}

            {/* Commit list */}
            {repo.commits.length === 0 ? (
                <div className="px-3 py-3 text-zinc-600 text-[11px]">No commits yet</div>
            ) : (
                <div>
                    {repo.commits.map((commit) => {
                        const isExpanded = vcStore.expandedCommits.has(commit.hash);
                        const files = vcStore.commitFiles.get(commit.hash);

                        return (
                            <div key={commit.hash}>
                                <button
                                    onClick={() => {
                                        vcStore.toggleCommitExpansion(commit.hash);
                                        if (!isExpanded && projectId) {
                                            vcStore.fetchCommitFiles(projectId, commit.hash, repoName);
                                        }
                                    }}
                                    className="w-full text-left px-3 py-2 hover:bg-[#1f1f1f] transition-colors"
                                >
                                    <div className="flex items-start gap-1.5">
                                        <ChevronRightIcon
                                            className={`w-3 h-3 mt-0.5 text-zinc-600 shrink-0 transition-transform ${
                                                isExpanded ? 'rotate-90' : ''
                                            }`}
                                        />
                                        <div className="flex-1 min-w-0">
                                            <div className="text-zinc-200 text-[11px] leading-snug truncate">
                                                {commit.message}
                                            </div>
                                            <div className="text-zinc-600 text-[10px] mt-0.5 flex items-center gap-1">
                                                <span>{commit.hash.slice(0, 7)}</span>
                                                <span>&middot;</span>
                                                <span>{formatRelativeDate(commit.date)}</span>
                                                {commit.files_changed_count > 0 && (
                                                    <>
                                                        <span>&middot;</span>
                                                        <span>{commit.files_changed_count} file{commit.files_changed_count > 1 ? 's' : ''}</span>
                                                    </>
                                                )}
                                                {repo.github_url && (
                                                    <>
                                                        <span>&middot;</span>
                                                        <span className={commit.pushed_to_github ? 'text-zinc-500' : 'text-amber-400'}>
                                                            {commit.pushed_to_github ? 'Synced' : 'Not synced'}
                                                        </span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </button>

                                {/* Expanded file list */}
                                {isExpanded && (
                                    <div className="pl-7 pr-3 pb-2">
                                        {files ? (
                                            files.map((file, i) => (
                                                <div key={i} className="flex items-center gap-2 py-0.5 text-[10px]">
                                                    <span className={`font-mono w-3 text-center ${STATUS_COLORS[file.status] || 'text-zinc-400'}`}>
                                                        {file.status}
                                                    </span>
                                                    <span className="text-zinc-400 truncate">{file.path}</span>
                                                </div>
                                            ))
                                        ) : vcStore.isLoadingFiles ? (
                                            <div className="text-zinc-600 text-[10px] py-1">Loading files...</div>
                                        ) : null}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* GitHub link */}
            {repo.github_url && (
                <div className="px-3 py-2 border-t border-[#222]">
                    <a
                        href={repo.github_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-400 hover:text-blue-300 text-[10px]"
                    >
                        View on GitHub &rarr;
                    </a>
                </div>
            )}
        </div>
    );
});

const HistoryTab = observer(() => {
    const vcStore = useVersionControlStore();

    return (
        <div>
            {vcStore.repoNames.map((repoName) => (
                <RepoSection
                    key={repoName}
                    repoName={repoName}
                    repo={vcStore.repos[repoName]}
                />
            ))}
        </div>
    );
});

export default HistoryTab;
