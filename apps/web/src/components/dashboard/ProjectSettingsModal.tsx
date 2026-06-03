import { useState, useEffect } from 'react';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { CheckCircleIcon, XCircleIcon, ArrowPathIcon, LinkIcon, CloudArrowUpIcon } from '@heroicons/react/24/solid';
import { FaGithub } from 'react-icons/fa';
import axiosInstance from '@/libs/axios';
import { usePathname } from 'next/navigation';
import {
    Dialog,
    DialogContent,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface ProjectSettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    projectId: string;
    projectName: string;
    defaultTab?: string;
}

export default function ProjectSettingsModal({ isOpen, onClose, projectId }: ProjectSettingsModalProps) {
    const pathname = usePathname();

    // GitHub State
    const [ghLoading, setGhLoading] = useState(true);
    const [ghConnection, setGhConnection] = useState<any>(null);
    const [ghLinkedRepo, setGhLinkedRepo] = useState<any>(null);
    const [userRepos, setUserRepos] = useState<any[]>([]);

    const [selectedRepoFullname, setSelectedRepoFullname] = useState('');
    const [createNewRepo, setCreateNewRepo] = useState(false);
    const [newRepoName, setNewRepoName] = useState('');
    const [newRepoPrivate, setNewRepoPrivate] = useState(true);
    const [actionLoading, setActionLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [showOverwriteConfirm, setShowOverwriteConfirm] = useState(false);

    const fetchGithubData = async () => {
        try {
            setGhLoading(true);
            setErrorMsg('');
            try {
                const connRes = await axiosInstance.get('/api/github/connection/');
                setGhConnection(connRes.data);

                const repRes = await axiosInstance.get('/api/github/repos/');
                setUserRepos(repRes.data);
            } catch (e: any) {
                setGhConnection(null);
                setUserRepos([]);
            }

            try {
                const linkRes = await axiosInstance.get(`/api/github/projects/${projectId}/github-repo/`);
                setGhLinkedRepo(linkRes.data);
            } catch (e: any) {
                setGhLinkedRepo(null);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setGhLoading(false);
        }
    };

    useEffect(() => {
        if (isOpen && projectId) {
            fetchGithubData();
        } else {
            setGhConnection(null);
            setGhLinkedRepo(null);
            setErrorMsg('');
            setCreateNewRepo(false);
            setShowOverwriteConfirm(false);
        }
    }, [isOpen, projectId]);

    useEffect(() => {
        if (!ghLinkedRepo) return;

        const handlePushComplete = () => {
            setGhLinkedRepo((prev: any) => ({ ...prev, push_status: 'success' }));
        };
        const handlePushFailed = () => {
            setGhLinkedRepo((prev: any) => ({ ...prev, push_status: 'error' }));
        };

        window.addEventListener('github-push-complete', handlePushComplete);
        window.addEventListener('github-push-failed', handlePushFailed);
        return () => {
            window.removeEventListener('github-push-complete', handlePushComplete);
            window.removeEventListener('github-push-failed', handlePushFailed);
        };
    }, [ghLinkedRepo]);

    const handleInstallApp = () => {
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
        // v3: Redirect to GitHub App install page (user picks repos to grant access)
        window.location.href = `${baseUrl}/api/github/install/?next=${encodeURIComponent(pathname || '')}`;
    };


    const handleLinkRepo = async () => {
        if (createNewRepo && !newRepoName.trim()) {
            setErrorMsg('Repository name is required');
            return;
        }
        if (!createNewRepo && !selectedRepoFullname) {
            setErrorMsg('Please select a repository');
            return;
        }

        setActionLoading(true);
        setErrorMsg('');
        try {
            const payload = createNewRepo ? {
                create_new: true,
                new_repo_name: newRepoName,
                new_repo_private: newRepoPrivate
            } : {
                create_new: false,
                repo_full_name: selectedRepoFullname
            };

            await axiosInstance.post(`/api/github/projects/${projectId}/github-repo/`, payload);
            await fetchGithubData();
            setShowOverwriteConfirm(false);
        } catch (e: any) {
            if (e.response && e.response.status === 409) {
                setShowOverwriteConfirm(true);
                setErrorMsg('');
            } else {
                setErrorMsg(e.response?.data?.detail || 'Failed to link repository');
            }
        } finally {
            setActionLoading(false);
        }
    };

    const handleLinkRepoConfirm = async () => {
        setActionLoading(true);
        setErrorMsg('');
        try {
            const payload = createNewRepo ? {
                create_new: true,
                new_repo_name: newRepoName,
                new_repo_private: newRepoPrivate,
                confirm_overwrite: true
            } : {
                create_new: false,
                repo_full_name: selectedRepoFullname,
                confirm_overwrite: true
            };

            await axiosInstance.post(`/api/github/projects/${projectId}/github-repo/`, payload);
            await fetchGithubData();
            setShowOverwriteConfirm(false);
        } catch (e: any) {
            setErrorMsg(e.response?.data?.detail || 'Failed to force-link repository');
        } finally {
            setActionLoading(false);
        }
    };

    const handleToggleAutoPush = async (newValue: boolean) => {
        setActionLoading(true);
        try {
            await axiosInstance.put(`/api/github/projects/${projectId}/github-repo/`, { auto_push: newValue });
            setGhLinkedRepo({ ...ghLinkedRepo, auto_push: newValue });
        } catch (e) {
            console.error("Toggle error", e);
        } finally {
            setActionLoading(false);
        }
    };

    const handleManualPush = async () => {
        setActionLoading(true);
        try {
            setGhLinkedRepo({ ...ghLinkedRepo, push_status: 'pushing' });
            await axiosInstance.post(`/api/github/projects/${projectId}/github-repo/push/`);
        } catch (e: any) {
            setGhLinkedRepo({ ...ghLinkedRepo, push_status: 'error' });
            setErrorMsg(e.response?.data?.detail || 'Push failed to initiate');
        } finally {
            setActionLoading(false);
        }
    };

    const handleUnlink = async () => {
        setActionLoading(true);
        try {
            await axiosInstance.delete(`/api/github/projects/${projectId}/github-repo/`);
            setGhLinkedRepo(null);
        } catch (e) {
            console.error("Unlink error", e);
        } finally {
            setActionLoading(false);
        }
    };

    const pushStatusConfig = {
        success: { label: 'Synced', color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', icon: <CheckCircleIcon className="w-3.5 h-3.5" /> },
        error: { label: 'Push Failed', color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/20', icon: <XCircleIcon className="w-3.5 h-3.5" /> },
        pushing: { label: 'Pushing...', color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/20', icon: <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" /> },
        idle: { label: 'Idle', color: 'text-zinc-500', bg: 'bg-zinc-500/10', border: 'border-zinc-500/20', icon: null },
    };

    const getStatusConfig = (status: string) => pushStatusConfig[status as keyof typeof pushStatusConfig] || pushStatusConfig.idle;

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                className="max-w-[480px] bg-[#0c0c0c] border-[#1e1e1e] p-0 gap-0 rounded-2xl overflow-hidden"
                showCloseButton={false}
            >
                <div className="sr-only">
                    <DialogTitle>Project GitHub Settings</DialogTitle>
                </div>
                {/* Header */}
                <div className="px-6 pt-5 pb-4 border-b border-[#1e1e1e]">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-[#161616] border border-[#2a2a2a] flex items-center justify-center">
                                <FaGithub className="text-[15px] text-zinc-400" />
                            </div>
                            <div>
                                <h3 className="text-[15px] font-semibold text-white leading-tight">GitHub</h3>
                                <p className="text-xs text-zinc-500 mt-0.5">Sync code to your repository</p>
                            </div>
                        </div>
                        <button
                            onClick={onClose}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-300 hover:bg-[#1a1a1a] transition-colors"
                        >
                            <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M11 3L3 11M3 3l8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className="p-6 max-h-[480px] overflow-y-auto">
                    {ghLoading ? (
                        <div className="flex flex-col items-center justify-center py-12">
                            <div className="w-7 h-7 border-2 border-zinc-700 border-t-zinc-400 rounded-full animate-spin" />
                            <p className="text-xs text-zinc-600 mt-3">Loading...</p>
                        </div>
                    ) : (
                        <div className="space-y-5">
                            {/* Error Banner */}
                            {errorMsg && (
                                <div className="flex items-start gap-2.5 bg-red-500/8 border border-red-500/15 rounded-xl px-4 py-3">
                                    <ExclamationTriangleIcon className="w-4 h-4 text-red-400 mt-0.5 flex-shrink-0" />
                                    <p className="text-[13px] text-red-400/90 leading-relaxed">{errorMsg}</p>
                                </div>
                            )}

                            {/* ── STATE 1: Not Connected ── */}
                            {!ghConnection && (
                                <div className="flex flex-col items-center text-center py-6">
                                    <div className="w-14 h-14 rounded-2xl bg-[#141414] border border-[#222] flex items-center justify-center mb-5">
                                        <FaGithub className="text-2xl text-zinc-500" />
                                    </div>
                                    <h4 className="text-[15px] font-medium text-white mb-1.5">Connect GitHub</h4>
                                    <p className="text-[13px] text-zinc-500 max-w-[300px] leading-relaxed mb-6">
                                        Connect your GitHub account and choose which repositories to sync with Deverse.
                                    </p>
                                    <Button
                                        onClick={handleInstallApp}
                                        className="h-10 px-5 bg-white text-black hover:bg-zinc-200 font-medium rounded-xl gap-2 text-[13px]"
                                    >
                                        <FaGithub className="text-base" />
                                        Connect GitHub
                                    </Button>
                                </div>
                            )}

                            {/* ── STATE 1.5: Connected via OAuth but App not installed ── */}
                            {ghConnection && !ghConnection.installed && !ghLinkedRepo && (
                                <div className="space-y-5">
                                    <div className="flex items-center gap-3 bg-[#131313] border border-[#1e1e1e] rounded-xl px-4 py-3">
                                        <img src={ghConnection.github_avatar_url} alt="" className="w-9 h-9 rounded-full ring-2 ring-[#222]" />
                                        <div className="flex-1 min-w-0">
                                            <div className="text-[13px] font-medium text-white truncate">{ghConnection.github_username}</div>
                                            <div className="text-xs text-zinc-500">GitHub connected</div>
                                        </div>
                                        <div className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0" />
                                    </div>
                                    <div className="bg-amber-500/8 border border-amber-500/15 rounded-xl px-4 py-3">
                                        <p className="text-[13px] text-amber-400/90 leading-relaxed mb-3">
                                            Complete your GitHub connection to choose which repositories to sync.
                                        </p>
                                        <Button
                                            onClick={handleInstallApp}
                                            className="h-9 px-4 bg-white text-black hover:bg-zinc-200 font-medium rounded-xl gap-2 text-[13px]"
                                        >
                                            <FaGithub className="text-sm" />
                                            Connect GitHub
                                        </Button>
                                    </div>
                                </div>
                            )}

                            {/* ── STATE 2: Connected + Installed, No Repo Linked ── */}
                            {ghConnection && ghConnection.installed && !ghLinkedRepo && (
                                <div className="space-y-5">
                                    {/* Connected user card */}
                                    <div className="flex items-center gap-3 bg-[#131313] border border-[#1e1e1e] rounded-xl px-4 py-3">
                                        <img
                                            src={ghConnection.github_avatar_url}
                                            alt=""
                                            className="w-9 h-9 rounded-full ring-2 ring-[#222]"
                                        />
                                        <div className="flex-1 min-w-0">
                                            <div className="text-[13px] font-medium text-white truncate">{ghConnection.github_username}</div>
                                            <div className="text-xs text-zinc-500">GitHub connected</div>
                                        </div>
                                        <div className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
                                    </div>

                                    {/* Overwrite confirmation */}
                                    {showOverwriteConfirm ? (
                                        <div className="space-y-4">
                                            <div className="bg-orange-500/8 border border-orange-500/20 rounded-xl p-4">
                                                <div className="flex items-start gap-2.5">
                                                    <ExclamationTriangleIcon className="w-5 h-5 text-orange-400 mt-0.5 flex-shrink-0" />
                                                    <div>
                                                        <h6 className="text-[13px] font-medium text-orange-400 mb-1">Repository has existing code</h6>
                                                        <p className="text-xs text-zinc-400 leading-relaxed">
                                                            Linking will force-push and overwrite all existing content. This cannot be undone.
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex gap-2">
                                                <Button
                                                    onClick={handleLinkRepoConfirm}
                                                    disabled={actionLoading}
                                                    className="flex-1 h-9 bg-red-600 hover:bg-red-700 text-white font-medium rounded-xl text-[13px]"
                                                >
                                                    {actionLoading ? 'Overwriting...' : 'Overwrite & Link'}
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    onClick={() => setShowOverwriteConfirm(false)}
                                                    disabled={actionLoading}
                                                    className="h-9 text-zinc-400 hover:text-white rounded-xl text-[13px]"
                                                >
                                                    Cancel
                                                </Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="space-y-4">
                                            {/* Mode selector */}
                                            <div className="flex rounded-xl bg-[#111] border border-[#1e1e1e] p-1 gap-1">
                                                <button
                                                    onClick={() => setCreateNewRepo(false)}
                                                    className={`flex-1 text-[13px] font-medium py-2 rounded-lg transition-all ${!createNewRepo
                                                        ? 'bg-[#1c1c1c] text-white shadow-sm'
                                                        : 'text-zinc-500 hover:text-zinc-300'
                                                        }`}
                                                >
                                                    Existing repo
                                                </button>
                                                <button
                                                    onClick={() => setCreateNewRepo(true)}
                                                    className={`flex-1 text-[13px] font-medium py-2 rounded-lg transition-all ${createNewRepo
                                                        ? 'bg-[#1c1c1c] text-white shadow-sm'
                                                        : 'text-zinc-500 hover:text-zinc-300'
                                                        }`}
                                                >
                                                    Create new
                                                </button>
                                            </div>

                                            {/* Existing repo dropdown */}
                                            {!createNewRepo ? (
                                                <div>
                                                    <label className="text-xs text-zinc-500 mb-1.5 block">Repository</label>
                                                    <div className="relative">
                                                        <select
                                                            className="w-full appearance-none bg-[#111] border border-[#1e1e1e] rounded-xl px-3.5 py-2.5 text-[13px] text-white focus:outline-none focus:border-[#333] transition-colors cursor-pointer pr-8"
                                                            value={selectedRepoFullname}
                                                            onChange={(e) => setSelectedRepoFullname(e.target.value)}
                                                        >
                                                            <option value="" className="bg-[#111] text-zinc-500">Select a repository...</option>
                                                            {userRepos.map(r => (
                                                                <option key={r.id} value={r.full_name} className="bg-[#111] text-white">{r.full_name}</option>
                                                            ))}
                                                        </select>
                                                        <svg className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-zinc-500" width="12" height="12" viewBox="0 0 12 12" fill="none">
                                                            <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                                        </svg>
                                                    </div>
                                                    {userRepos.length === 0 && (
                                                        <p className="text-xs text-zinc-600 mt-2">No repos found. Try creating a new one instead.</p>
                                                    )}
                                                </div>
                                            ) : (
                                                <div className="space-y-3">
                                                    <div>
                                                        <label className="text-xs text-zinc-500 mb-1.5 block">Repository name</label>
                                                        <Input
                                                            className="bg-[#111] border-[#1e1e1e] text-white rounded-xl h-10 text-[13px] focus-visible:ring-[#333] placeholder:text-zinc-600"
                                                            placeholder="my-awesome-project"
                                                            value={newRepoName}
                                                            onChange={(e) => setNewRepoName(e.target.value)}
                                                        />
                                                    </div>
                                                    <div className="flex items-center justify-between">
                                                        <Label htmlFor="private-repo" className="text-[13px] text-zinc-400 font-normal cursor-pointer">
                                                            Private repository
                                                        </Label>
                                                        <Switch
                                                            id="private-repo"
                                                            checked={newRepoPrivate}
                                                            onCheckedChange={setNewRepoPrivate}
                                                        />
                                                    </div>
                                                </div>
                                            )}

                                            <Button
                                                onClick={handleLinkRepo}
                                                disabled={actionLoading || (!createNewRepo && !selectedRepoFullname) || (createNewRepo && !newRepoName)}
                                                className="w-full h-10 bg-white text-black hover:bg-zinc-200 font-medium rounded-xl text-[13px] gap-2"
                                            >
                                                {actionLoading ? (
                                                    <>
                                                        <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" />
                                                        Linking...
                                                    </>
                                                ) : (
                                                    <>
                                                        <LinkIcon className="w-3.5 h-3.5" />
                                                        Link Repository
                                                    </>
                                                )}
                                            </Button>

                                            {/* Manage repo access link */}
                                            {ghConnection.configure_url && (
                                                <p className="text-center">
                                                    <a
                                                        href={ghConnection.configure_url}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
                                                    >
                                                        Manage repo access on GitHub &rarr;
                                                    </a>
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* ── STATE 3: Connected & Linked ── */}
                            {ghConnection && ghLinkedRepo && (
                                <div className="space-y-4">
                                    {/* Repo card */}
                                    <div className="bg-[#131313] border border-[#1e1e1e] rounded-xl overflow-hidden">
                                        {/* Repo header */}
                                        <div className="px-4 py-3.5 flex items-center justify-between">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <img
                                                    src={ghConnection.github_avatar_url}
                                                    alt=""
                                                    className="w-8 h-8 rounded-full ring-2 ring-[#222] flex-shrink-0"
                                                />
                                                <div className="min-w-0">
                                                    <a
                                                        href={ghLinkedRepo.repo_url}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="text-[13px] font-medium text-white hover:text-blue-400 transition-colors truncate block"
                                                    >
                                                        {ghLinkedRepo.repo_full_name}
                                                    </a>
                                                </div>
                                            </div>
                                            {(() => {
                                                const cfg = getStatusConfig(ghLinkedRepo.push_status);
                                                return (
                                                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-lg ${cfg.bg} ${cfg.color} ${cfg.border} border flex-shrink-0`}>
                                                        {cfg.icon}
                                                        {cfg.label}
                                                    </span>
                                                );
                                            })()}
                                        </div>

                                        {/* Divider */}
                                        <div className="border-t border-[#1e1e1e]" />

                                        {/* Auto-push toggle */}
                                        <div className="px-4 py-3 flex items-center justify-between">
                                            <div>
                                                <div className="text-[13px] font-medium text-zinc-300">Auto-push</div>
                                                <div className="text-xs text-zinc-600 mt-0.5">Push after every code generation phase</div>
                                            </div>
                                            <Switch
                                                checked={ghLinkedRepo.auto_push}
                                                onCheckedChange={handleToggleAutoPush}
                                                disabled={actionLoading}
                                            />
                                        </div>
                                    </div>

                                    {/* Action buttons */}
                                    <div className="flex gap-2">
                                        <Button
                                            onClick={handleManualPush}
                                            disabled={actionLoading || ghLinkedRepo.push_status === 'pushing'}
                                            className="flex-1 h-9 bg-[#161616] border border-[#222] hover:bg-[#1c1c1c] hover:border-[#2a2a2a] text-zinc-300 font-medium rounded-xl text-[13px] gap-2"
                                        >
                                            <CloudArrowUpIcon className="w-3.5 h-3.5" />
                                            Push Now
                                        </Button>
                                        <Button
                                            onClick={handleUnlink}
                                            disabled={actionLoading}
                                            className="h-9 px-4 bg-transparent border border-[#222] hover:bg-red-500/10 hover:border-red-500/20 text-zinc-500 hover:text-red-400 font-medium rounded-xl text-[13px] transition-all"
                                        >
                                            Unlink
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
