'use client';

import { useState } from 'react';
import { observer } from 'mobx-react-lite';
import { useEditorStore, useProjectStore, useChatStore, useCanvasStore } from '@/stores';
import { useEditorEngine } from '@/stores/editor';
import { Cog6ToothIcon } from '@heroicons/react/24/outline';
import { FaGithub } from 'react-icons/fa';
import ProjectSettingsModal from '../dashboard/ProjectSettingsModal';
import { useAuthContext } from '@/context/AuthContext';
import { ArrowRightOnRectangleIcon } from '@heroicons/react/24/outline';

const TopBar = observer(() => {
    const editorStore = useEditorStore();
    const projectStore = useProjectStore();
    const chatStore = useChatStore();
    const canvasStore = useCanvasStore();
    const { frameManager } = useEditorEngine();
    const { user, logout } = useAuthContext();
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [settingsTab, setSettingsTab] = useState('general');

    const isDesignMode = editorStore.mode === 'design';
    const isInteractMode = editorStore.mode === 'interact';
    const isCodeMode = editorStore.mode === 'code';

    // Active frame for interact mode dimensions
    const interactFrame = isInteractMode
        ? canvasStore.frames.find(f => f.id === frameManager.activeFrameId) || canvasStore.frames[0]
        : null;

    return (
        <header className="h-12 bg-[#0f0f0f] border-b border-[#2a2a2a] flex items-center justify-between px-4">
            {/* Left Section - Logo & Project Name */}
            <div className="flex items-center gap-3">
                <button
                    onClick={() => chatStore.requestNavigation('/projects')}
                    className="flex items-center gap-2"
                    aria-label="Go to projects"
                >
                    <div className="w-7 h-7 rounded-md bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center">
                        <span className="text-white font-bold text-sm">D</span>
                    </div>
                </button>
                <span className="text-white text-[13px] font-medium">
                    {projectStore.project?.name || 'Untitled Project'}
                </span>
            </div>

            {/* Center Section - Mode Toggle */}
            <div className="flex items-center bg-[#1a1a1a] rounded-lg p-1">
                <button
                    onClick={() => editorStore.setMode('design')}
                    className={`px-4 py-1.5 text-[12px] rounded-md transition-colors ${isDesignMode
                        ? 'bg-[#2a2a2a] text-white'
                        : 'text-[#888] hover:text-white'
                        }`}
                >
                    Design
                </button>
                {isCodeMode ? (
                    <button
                        onClick={() => editorStore.setMode('code')}
                        className="px-4 py-1.5 text-[12px] rounded-md bg-[#2a2a2a] text-white"
                    >
                        Code
                    </button>
                ) : (
                    <button
                        onClick={() => editorStore.setMode('interact')}
                        className={`px-4 py-1.5 text-[12px] rounded-md transition-colors ${isInteractMode
                            ? 'bg-[#2a2a2a] text-white'
                            : 'text-[#888] hover:text-white'
                            }`}
                    >
                        Interact
                    </button>
                )}
            </div>

            {/* Right Section - Actions */}
            <div className="flex items-center gap-2">
                {/* Interact Mode Dimensions */}
                {isInteractMode && interactFrame && (
                    <div className="flex items-center gap-1.5 mr-2">
                        <label className="text-[11px] text-[#888]">W</label>
                        <input
                            type="number"
                            value={Math.round(interactFrame.width)}
                            onChange={(e) => {
                                const w = parseInt(e.target.value, 10);
                                if (!isNaN(w) && w > 0) canvasStore.resizeFrame(interactFrame.id, w, interactFrame.height);
                            }}
                            className="w-16 px-2 py-1 bg-[#1a1a1a] border border-[#333] rounded-md text-white text-[12px] text-center focus:outline-none focus:border-blue-500"
                        />
                        <span className="text-[#555] text-[11px] mx-0.5">×</span>
                        <label className="text-[11px] text-[#888]">H</label>
                        <input
                            type="number"
                            value={Math.round(interactFrame.height)}
                            onChange={(e) => {
                                const h = parseInt(e.target.value, 10);
                                if (!isNaN(h) && h > 0) canvasStore.resizeFrame(interactFrame.id, interactFrame.width, h);
                            }}
                            className="w-16 px-2 py-1 bg-[#1a1a1a] border border-[#333] rounded-md text-white text-[12px] text-center focus:outline-none focus:border-blue-500"
                        />
                    </div>
                )}

                {/* Chat/Edit Toggle (hidden in interact mode) */}
                {!isInteractMode && (
                    <div className="flex items-center bg-[#1a1a1a] rounded-lg p-1">
                        <button
                            onClick={() => editorStore.setRightPanelMode('chat')}
                            className={`px-3 py-1 text-[11px] rounded-md transition-colors ${editorStore.rightPanelMode === 'chat'
                                ? 'bg-[#2a2a2a] text-white'
                                : 'text-[#888] hover:text-white'
                                }`}
                        >
                            Chat
                        </button>
                        <button
                            onClick={() => editorStore.setRightPanelMode('edit')}
                            className={`px-3 py-1 text-[11px] rounded-md transition-colors ${editorStore.rightPanelMode === 'edit'
                                ? 'bg-[#2a2a2a] text-white'
                                : 'text-[#888] hover:text-white'
                                }`}
                        >
                            Edit
                        </button>
                    </div>
                )}

                {/* Github Integration */}
                <button
                    onClick={() => {
                        setSettingsTab('github');
                        setIsSettingsOpen(true);
                    }}
                    className="p-2 text-[#888] hover:text-white transition-colors"
                    title="Connect GitHub"
                >
                    <FaGithub className="w-4 h-4" />
                </button>

                {/* Settings */}
                <button
                    onClick={() => {
                        setSettingsTab('general');
                        setIsSettingsOpen(true);
                    }}
                    className="p-2 text-[#888] hover:text-white transition-colors"
                    title="Settings"
                >
                    <Cog6ToothIcon className="w-4 h-4" />
                </button>

                {/* Publish Button */}
                <button className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-medium rounded-lg transition-colors">
                    Publish
                </button>

                {/* User Avatar */}
                <div className="flex items-center gap-3 ml-1 border-l border-[#2a2a2a] pl-3">
                    <div className="w-7 h-7 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
                        <span className="text-white text-[11px] font-medium">
                            {user?.full_name ? user.full_name.substring(0, 1).toUpperCase() : 'U'}
                        </span>
                    </div>
                    {/* Logout Button */}
                    <button
                        onClick={() => chatStore.requestLeave(() => logout())}
                        className="p-1.5 text-[#888888] hover:text-white hover:bg-[#2a2a2a] rounded-md transition-colors"
                        title="Logout"
                    >
                        <ArrowRightOnRectangleIcon className="w-4 h-4" />
                    </button>
                </div>
            </div>

            {/* Project Settings Modal */}
            {projectStore.project && (
                <ProjectSettingsModal
                    isOpen={isSettingsOpen}
                    onClose={() => setIsSettingsOpen(false)}
                    projectId={projectStore.project.id}
                    projectName={projectStore.project.name}
                    defaultTab={settingsTab}
                />
            )}
        </header>
    );
});

export default TopBar;
