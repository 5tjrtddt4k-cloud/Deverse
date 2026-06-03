'use client';

import { useEffect } from 'react';
import { observer } from 'mobx-react-lite';
import { useVersionControlStore, useProjectStore } from '@/stores';
import HistoryTab from './VersionControl/HistoryTab';
import ChangesTab from './VersionControl/ChangesTab';

const VersionControlPanel = observer(() => {
    const vcStore = useVersionControlStore();
    const projectStore = useProjectStore();
    const projectId = projectStore.project?.id;

    useEffect(() => {
        if (projectId) {
            vcStore.fetchVersionControl(projectId);
        }
        return () => vcStore.reset();
    }, [projectId, vcStore]);

    const uncommittedCount = vcStore.totalUncommittedCount;

    return (
        <div className="flex flex-col h-full">
            {/* Header */}
            <div className="px-4 py-3 border-b border-[#2a2a2a]">
                <h3 className="text-white text-[13px] font-medium">Version Control</h3>
            </div>

            {/* Tab bar */}
            <div className="flex border-b border-[#2a2a2a]">
                <button
                    onClick={() => vcStore.setActiveTab('history')}
                    className={`flex-1 py-2 text-[12px] font-medium transition-colors ${
                        vcStore.activeTab === 'history'
                            ? 'text-white border-b-2 border-blue-500'
                            : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                >
                    History
                </button>
                <button
                    onClick={() => vcStore.setActiveTab('changes')}
                    className={`flex-1 py-2 text-[12px] font-medium transition-colors relative ${
                        vcStore.activeTab === 'changes'
                            ? 'text-white border-b-2 border-blue-500'
                            : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                >
                    Changes
                    {uncommittedCount > 0 && (
                        <span className="ml-1.5 bg-blue-600 text-white text-[10px] px-1.5 py-0.5 rounded-full min-w-[18px] inline-block text-center">
                            {uncommittedCount}
                        </span>
                    )}
                </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto custom-scrollbar">
                {vcStore.isLoading ? (
                    <div className="flex items-center justify-center py-12">
                        <div className="text-zinc-500 text-[12px]">Loading version history...</div>
                    </div>
                ) : vcStore.repoNames.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                        <div className="text-zinc-500 text-[12px]">
                            No repositories found. Version history will appear here once the first phase completes.
                        </div>
                    </div>
                ) : vcStore.activeTab === 'history' ? (
                    <HistoryTab />
                ) : (
                    <ChangesTab />
                )}
            </div>
        </div>
    );
});

export default VersionControlPanel;
