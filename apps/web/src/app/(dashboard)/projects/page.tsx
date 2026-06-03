'use client';

import { useState, useEffect, useRef } from 'react';
import { observer } from 'mobx-react-lite';
import { MagnifyingGlassIcon, PlusIcon, PencilIcon, EllipsisVerticalIcon, LinkIcon, TrashIcon, ArrowTopRightOnSquareIcon, ClipboardIcon } from '@heroicons/react/24/solid';
import { useProjectStore } from '@/stores';
import { useRouter } from 'next/navigation';

import DeleteProjectModal from '@/components/dashboard/DeleteProjectModal';
import ProjectSettingsModal from '@/components/dashboard/ProjectSettingsModal';
import type { Project } from '@/types/editor';

function ProjectStatusBadge({ status }: { status: Project['status'] }) {
    if (status === 'ready') return null;

    const configs: Record<string, { label: string; dot: string; text: string; bg: string; border: string; spin?: boolean }> = {
        stopped: {
            label: 'Sleeping',
            dot: '#f59e0b',
            text: 'rgba(251,191,36,0.9)',
            bg: 'rgba(245,158,11,0.08)',
            border: 'rgba(245,158,11,0.2)',
        },
        failed: {
            label: 'Error',
            dot: '#ef4444',
            text: 'rgba(252,165,165,0.9)',
            bg: 'rgba(239,68,68,0.08)',
            border: 'rgba(239,68,68,0.2)',
        },
        pending: {
            label: 'Building',
            dot: '#6366f1',
            text: 'rgba(165,180,252,0.9)',
            bg: 'rgba(99,102,241,0.08)',
            border: 'rgba(99,102,241,0.2)',
            spin: true,
        },
        initializing: {
            label: 'Starting',
            dot: '#6366f1',
            text: 'rgba(165,180,252,0.9)',
            bg: 'rgba(99,102,241,0.08)',
            border: 'rgba(99,102,241,0.2)',
            spin: true,
        },
        cloning_repos: {
            label: 'Cloning',
            dot: '#6366f1',
            text: 'rgba(165,180,252,0.9)',
            bg: 'rgba(99,102,241,0.08)',
            border: 'rgba(99,102,241,0.2)',
            spin: true,
        },
        creating_containers: {
            label: 'Building',
            dot: '#6366f1',
            text: 'rgba(165,180,252,0.9)',
            bg: 'rgba(99,102,241,0.08)',
            border: 'rgba(99,102,241,0.2)',
            spin: true,
        },
        installing_dependencies: {
            label: 'Installing',
            dot: '#6366f1',
            text: 'rgba(165,180,252,0.9)',
            bg: 'rgba(99,102,241,0.08)',
            border: 'rgba(99,102,241,0.2)',
            spin: true,
        },
        starting_services: {
            label: 'Starting',
            dot: '#6366f1',
            text: 'rgba(165,180,252,0.9)',
            bg: 'rgba(99,102,241,0.08)',
            border: 'rgba(99,102,241,0.2)',
            spin: true,
        },
    };

    const cfg = configs[status];
    if (!cfg) return null;

    return (
        <div
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '2px 8px',
                borderRadius: 99,
                fontSize: 10,
                fontWeight: 500,
                color: cfg.text,
                background: cfg.bg,
                border: `1px solid ${cfg.border}`,
                letterSpacing: '0.03em',
            }}
        >
            {cfg.spin ? (
                <div
                    style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        border: `1.5px solid ${cfg.dot}`,
                        borderTopColor: 'transparent',
                        animation: 'spin 0.8s linear infinite',
                        flexShrink: 0,
                    }}
                />
            ) : (
                <div
                    style={{
                        width: 5,
                        height: 5,
                        borderRadius: '50%',
                        background: cfg.dot,
                        flexShrink: 0,
                        boxShadow: `0 0 4px ${cfg.dot}`,
                    }}
                />
            )}
            {cfg.label}
        </div>
    );
}

function ProjectsPage() {
    const projectStore = useProjectStore();
    const router = useRouter();
    const [searchQuery, setSearchQuery] = useState('');

    // UI State for Actions
    const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
    const [renameModalOpen, setRenameModalOpen] = useState(false);
    const [projectToRename, setProjectToRename] = useState<{ id: string, name: string } | null>(null);
    const [newName, setNewName] = useState('');

    // Delete Modal State
    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [projectToDelete, setProjectToDelete] = useState<{ id: string, name: string } | null>(null);

    // Settings Modal State
    const [settingsModalOpen, setSettingsModalOpen] = useState(false);
    const [projectForSettings, setProjectForSettings] = useState<{ id: string, name: string } | null>(null);

    const menuRef = useRef<HTMLDivElement>(null);

    // Fetch projects on mount
    useEffect(() => {
        projectStore.fetchAllProjects();
    }, [projectStore]);

    // Close menu when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setActiveMenuId(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const filteredProjects = projectStore.projects.filter(project =>
        project.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const handleEditProject = (projectId: string) => {
        router.push(`/editor/${projectId}`);
    };

    const handleRenameClick = (project: { id: string, name: string }) => {
        setProjectToRename(project);
        setNewName(project.name);
        setRenameModalOpen(true);
        setActiveMenuId(null);
    };

    const handleRenameSubmit = async () => {
        if (projectToRename && newName.trim()) {
            await projectStore.renameProject(projectToRename.id, newName);
            setRenameModalOpen(false);
            setProjectToRename(null);
        }
    };

    const handleSettingsClick = (project: { id: string, name: string }) => {
        setProjectForSettings(project);
        setSettingsModalOpen(true);
        setActiveMenuId(null);
    };

    const handleDeleteClick = (project: { id: string, name: string }) => {
        setProjectToDelete(project);
        setDeleteModalOpen(true);
        setActiveMenuId(null);
    };

    const handleConfirmDelete = async () => {
        if (projectToDelete) {
            await projectStore.deleteProject(projectToDelete.id);
            setProjectToDelete(null);
            setDeleteModalOpen(false); // Close modal after successful deletion
        }
    };

    const handleCopyUrl = (url: string) => {
        navigator.clipboard.writeText(url);
        // Could add a toast here
        setActiveMenuId(null);
    };

    const handleOpenInNewTab = (url: string) => {
        window.open(url.startsWith('http') ? url : `https://${url}`, '_blank');
        setActiveMenuId(null);
    };

    return (
        <div className="p-6 bg-[#0f0f0f] min-h-screen">
            {/* Header */}
            <h1 className="text-white text-[18px] font-medium mb-6">All Projects</h1>

            {/* Search Bar */}
            <div className="relative max-w-md mb-8">
                <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#555]" />
                <input
                    type="text"
                    placeholder="Type your search here"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-transparent border border-[#333] rounded-lg text-[13px] text-white placeholder:text-[#555] focus:outline-none focus:border-[#444] transition-colors"
                />
            </div>

            {/* Loading State */}
            {projectStore.isLoadingProjects && (
                <div className="text-center py-12">
                    <div className="inline-block w-6 h-6 border-2 border-[#555] border-t-white rounded-full animate-spin mb-3"></div>
                    <p className="text-[#555] text-[13px]">Loading projects...</p>
                </div>
            )}

            {/* Error State */}
            {projectStore.projectsError && !projectStore.isLoadingProjects && (
                <div className="text-center py-12">
                    <p className="text-red-400 text-[13px]">{projectStore.projectsError}</p>
                    <button
                        onClick={() => projectStore.fetchAllProjects()}
                        className="mt-3 text-[#888] text-[12px] hover:text-white transition-colors"
                    >
                        Try again
                    </button>
                </div>
            )}

            {/* Projects Grid */}
            {!projectStore.isLoadingProjects && !projectStore.projectsError && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 pb-20">
                    {/* Create New Project Card */}
                    <button
                        onClick={() => router.push('/projects/new')}
                        className="group flex flex-col items-center justify-center aspect-[4/3] rounded-lg border-2 border-dashed border-[#333] hover:border-[#444] transition-colors cursor-pointer"
                    >
                        <div className="mb-3">
                            <PlusIcon className="w-8 h-8 text-[#555] group-hover:text-[#777] transition-colors" />
                        </div>
                        <span className="text-[#888] text-[13px] group-hover:text-[#aaa] transition-colors">
                            Create New Project
                        </span>
                    </button>

                    {/* Project Cards */}
                    {filteredProjects.map((project) => {
                        const activeDeployment = project.deployments?.find(d => d.is_active);
                        const displayUrl = activeDeployment?.frontend_url || `${project.name.toLowerCase().replace(/\s+/g, '-')}.deverse.app`;

                        return (
                            <div key={project.id} className="group relative">
                                {/* Thumbnail */}
                                <div
                                    className="aspect-[4/3] rounded-lg overflow-hidden mb-3 cursor-pointer relative"
                                    onClick={() => handleEditProject(project.id)}
                                    style={{
                                        background: `
                                            radial-gradient(ellipse 100% 80% at 50% 100%, rgba(0, 100, 255, 0.8) 0%, rgba(0, 60, 200, 0.5) 30%, transparent 60%),
                                            radial-gradient(ellipse 80% 50% at 50% 90%, rgba(20, 80, 220, 0.6) 0%, transparent 50%),
                                            linear-gradient(180deg, #0a0a18 0%, #0f0f20 50%, #101028 100%)
                                        `,
                                    }}
                                >
                                    {project.status !== 'ready' && (
                                        <div className="absolute top-2 left-2 z-10">
                                            <ProjectStatusBadge status={project.status} />
                                        </div>
                                    )}
                                </div>

                                {/* Project Info */}
                                <div className="flex items-start justify-between">
                                    <div className="flex-1 min-w-0">
                                        <h3 className="text-white text-[13px] font-medium truncate mb-0.5" title={project.name}>
                                            {project.name}
                                        </h3>
                                        <div className="flex items-center gap-1 text-[#666] text-[11px] truncate">
                                            <LinkIcon className="w-3 h-3 flex-shrink-0" />
                                            <a
                                                href={displayUrl.startsWith('http') ? displayUrl : `https://${displayUrl}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="truncate hover:text-[#888] transition-colors"
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                {displayUrl}
                                            </a>
                                        </div>
                                    </div>

                                    {/* Action Buttons */}
                                    <div className="flex items-center gap-1 ml-2">
                                        <button
                                            className="p-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors"
                                            onClick={() => handleEditProject(project.id)}
                                            title="Edit Project"
                                        >
                                            <PencilIcon className="w-3.5 h-3.5" />
                                        </button>
                                        <div className="relative">
                                            <button
                                                className={`p-1.5 rounded-md hover:bg-[#222] ${activeMenuId === project.id ? 'text-white bg-[#222]' : 'text-[#666]'} hover:text-white transition-colors`}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setActiveMenuId(activeMenuId === project.id ? null : project.id);
                                                }}
                                            >
                                                <EllipsisVerticalIcon className="w-3.5 h-3.5" />
                                            </button>

                                            {/* Dropdown Menu */}
                                            {activeMenuId === project.id && (
                                                <div
                                                    ref={menuRef}
                                                    className="absolute right-0 top-full mt-2 w-[220px] bg-[#222] border border-[#333] rounded-xl shadow-2xl z-20 p-1.5 flex flex-col"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    <div className="flex flex-col gap-0.5 mb-1.5">
                                                        <button
                                                            className="w-full text-left px-3 py-2 text-[13px] text-[#e0e0e0] hover:bg-[#333] rounded-lg transition-colors font-medium"
                                                            onClick={() => handleOpenInNewTab(displayUrl)}
                                                        >
                                                            Open in New Tab
                                                        </button>
                                                        <button
                                                            className="w-full text-left px-3 py-2 text-[13px] text-[#e0e0e0] hover:bg-[#333] rounded-lg transition-colors font-medium"
                                                            onClick={() => handleCopyUrl(displayUrl)}
                                                        >
                                                            Copy Link
                                                        </button>
                                                        <button
                                                            className="w-full text-left px-3 py-2 text-[13px] text-[#e0e0e0] hover:bg-[#333] rounded-lg transition-colors font-medium"
                                                            onClick={() => handleRenameClick(project)}
                                                        >
                                                            Rename
                                                        </button>
                                                        <button
                                                            className="w-full text-left px-3 py-2 text-[13px] text-[#e0e0e0] hover:bg-[#333] rounded-lg transition-colors font-medium"
                                                            onClick={() => handleSettingsClick(project)}
                                                        >
                                                            Settings
                                                        </button>
                                                    </div>

                                                    <div className="pt-1">
                                                        <button
                                                            className="w-full text-center px-3 py-2 text-[13px] text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors font-medium"
                                                            onClick={() => handleDeleteClick(project)}
                                                        >
                                                            Delete
                                                        </button>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Empty State */}
            {!projectStore.isLoadingProjects && !projectStore.projectsError && projectStore.projects.length === 0 && (
                <div className="text-center py-12">
                    <p className="text-[#555] text-[13px]">
                        No projects yet. Create your first project to get started.
                    </p>
                </div>
            )}

            {/* Rename Modal */}
            {renameModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
                    <div className="bg-[#1a1a1a] border border-[#333] rounded-lg p-6 w-[400px] shadow-2xl">
                        <h3 className="text-white text-[16px] font-medium mb-4">Rename Project</h3>
                        <input
                            type="text"
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            className="w-full px-4 py-2.5 bg-[#0a0a0a] border border-[#333] rounded-md text-white text-[14px] focus:outline-none focus:border-blue-600 transition-colors mb-6"
                            placeholder="Enter project name"
                            autoFocus
                        />
                        <div className="flex justify-end gap-3">
                            <button
                                onClick={() => setRenameModalOpen(false)}
                                className="px-4 py-2 text-[#ccc] text-[13px] hover:text-white transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleRenameSubmit}
                                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-[13px] rounded-md transition-colors"
                            >
                                Save Changes
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Modal */}
            <DeleteProjectModal
                isOpen={deleteModalOpen}
                onClose={() => setDeleteModalOpen(false)}
                onConfirm={handleConfirmDelete}
                projectName={projectToDelete?.name || ''}
            />

            {/* Settings Modal */}
            <ProjectSettingsModal
                isOpen={settingsModalOpen}
                onClose={() => setSettingsModalOpen(false)}
                projectId={projectForSettings?.id || ''}
                projectName={projectForSettings?.name || ''}
            />
        </div>
    );
}

export default observer(ProjectsPage);
