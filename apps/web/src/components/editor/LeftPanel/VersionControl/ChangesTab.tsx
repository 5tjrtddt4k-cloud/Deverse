'use client';

import { observer } from 'mobx-react-lite';
import { useVersionControlStore } from '@/stores';
import type { RepoStatus } from '@/types/versionControl';

const STATUS_LABELS: Record<string, string> = {
    M: 'Modified',
    A: 'Added',
    D: 'Deleted',
    '??': 'Untracked',
    R: 'Renamed',
};

const STATUS_COLORS: Record<string, string> = {
    M: 'text-amber-400',
    A: 'text-green-400',
    D: 'text-red-400',
    '??': 'text-green-400',
    R: 'text-blue-400',
};

interface RepoChangesProps {
    repoName: string;
    repo: RepoStatus;
}

const RepoChanges = observer(({ repoName, repo }: RepoChangesProps) => {
    const files = repo.uncommitted_changes?.files || [];
    const label = repoName.charAt(0).toUpperCase() + repoName.slice(1);

    return (
        <div className="border-b border-[#2a2a2a] last:border-b-0">
            {/* Repo header */}
            <div className="flex items-center justify-between px-3 py-2 bg-[#161616]">
                <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${repoName === 'backend' ? 'bg-blue-500' : 'bg-green-500'}`} />
                    <span className="text-zinc-200 text-[12px] font-medium">{label}</span>
                </div>
                <span className="text-zinc-500 text-[10px]">
                    {files.length} change{files.length !== 1 ? 's' : ''}
                </span>
            </div>

            {/* File list */}
            {files.length === 0 ? (
                <div className="px-3 py-3 text-zinc-600 text-[11px]">No uncommitted changes</div>
            ) : (
                <div>
                    {files.map((file, i) => (
                        <div
                            key={i}
                            className="flex items-center gap-2 px-3 py-1 hover:bg-[#1f1f1f] text-[11px]"
                        >
                            <span className={`font-mono w-4 text-center shrink-0 ${STATUS_COLORS[file.status] || 'text-zinc-400'}`}>
                                {file.status}
                            </span>
                            <span className="text-zinc-300 truncate flex-1">{file.path}</span>
                            <span className="text-zinc-600 text-[10px] shrink-0">
                                {STATUS_LABELS[file.status] || file.status}
                            </span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
});

const ChangesTab = observer(() => {
    const vcStore = useVersionControlStore();

    if (vcStore.totalUncommittedCount === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                <div className="text-zinc-400 text-[12px] font-medium mb-1">All changes committed</div>
                <div className="text-zinc-600 text-[11px]">
                    No uncommitted files. Everything is saved.
                </div>
            </div>
        );
    }

    return (
        <div>
            <div className="px-3 py-2 text-zinc-500 text-[10px]">
                These changes will be committed when the current phase completes.
            </div>
            {vcStore.repoNames.map((repoName) => (
                <RepoChanges
                    key={repoName}
                    repoName={repoName}
                    repo={vcStore.repos[repoName]}
                />
            ))}
        </div>
    );
});

export default ChangesTab;
