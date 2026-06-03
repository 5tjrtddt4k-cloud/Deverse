'use client';

import { observer } from 'mobx-react-lite';
import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useProjectStore, useCanvasStore } from '@/stores';
import { ArrowTopRightOnSquareIcon, ArrowPathIcon, XMarkIcon, EllipsisVerticalIcon, GlobeAltIcon, BoltIcon, ArrowUpTrayIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import axiosInstance from '@/libs/axios';
import type { PreviewFrame as PreviewFrameType } from '@/stores/CanvasStore';

interface FrameHeaderProps {
    frame: PreviewFrameType;
    isActive?: boolean;
    onRefresh: () => void;
    onOpenNewTab: () => void;
    onRestartServer: () => void;
    onRemove: () => void;
    visible: boolean;
}

/** Below this zoom level, collapse action icons into a 3-dot menu */
const COLLAPSE_ZOOM = 0.55;

const FrameHeader = observer(({ frame, isActive = false, onRefresh, onOpenNewTab, onRestartServer, onRemove, visible }: FrameHeaderProps) => {
    const projectStore = useProjectStore();
    const canvasStore = useCanvasStore();
    const [menuOpen, setMenuOpen] = useState(false);
    const menuBtnRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });

    const previewUrl = projectStore.previewUrl;
    const zoom = canvasStore.zoom;
    const collapsed = zoom < COLLAPSE_ZOOM;

    // Counter-scale: fully cancel canvas zoom so header stays constant screen size
    const counterScale = 1 / zoom;

    const openMenu = () => {
        if (!menuBtnRef.current) return;
        const rect = menuBtnRef.current.getBoundingClientRect();
        setMenuPos({
            top: rect.bottom + 4,
            left: rect.right - 160,
        });
        setMenuOpen(true);
    };

    const handleMenuAction = (action: () => void) => {
        action();
        setMenuOpen(false);
    };

    // Close menu on click outside
    useEffect(() => {
        if (!menuOpen) return;
        const close = (e: PointerEvent) => {
            if (menuRef.current?.contains(e.target as Node) || menuBtnRef.current?.contains(e.target as Node)) return;
            setMenuOpen(false);
        };
        window.addEventListener('pointerdown', close);
        return () => window.removeEventListener('pointerdown', close);
    }, [menuOpen]);

    // Shorten URL for display
    const shortUrl = (() => {
        if (!previewUrl) return '';
        try {
            const u = new URL(previewUrl);
            return u.host;
        } catch {
            return previewUrl;
        }
    })();

    const accentColor = isActive ? 'text-blue-400' : 'text-[#888]';
    const iconBtnCls = `p-1 rounded-md transition-colors ${isActive ? 'text-blue-400/60 hover:text-blue-400 hover:bg-blue-400/10' : 'text-[#555] hover:text-[#999] hover:bg-[#ffffff08]'}`;

    // Data update for data_visualizer / slides projects
    const isDataProject = ['data_visualizer', 'slides'].includes(projectStore.project?.project_type || '');
    const dataInputRef = useRef<HTMLInputElement>(null);
    const [isUpdatingData, setIsUpdatingData] = useState(false);

    const handleDataFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        const projectId = projectStore.project?.id;
        if (!projectId) return;

        setIsUpdatingData(true);
        try {
            const formData = new FormData();
            formData.append('file', file);
            await axiosInstance.post(`/api/projects/${projectId}/update-data/`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            toast.success('Data updated! Refreshing preview...');
            setTimeout(onRefresh, 1000);
        } catch (err: any) {
            const data = err.response?.data;
            if (data?.compatible === false) {
                toast.error('Schema changed — columns don\'t match. Re-create the project with the new file.');
            } else {
                toast.error(data?.error || 'Failed to update data');
            }
        } finally {
            setIsUpdatingData(false);
        }
    }, [projectStore.project?.id, onRefresh]);

    return (
        <>
        {/* Hidden file input for data update */}
        {isDataProject && (
            <input
                ref={dataInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.tsv"
                className="hidden"
                onChange={handleDataFileChange}
            />
        )}
        <div
            className="h-8 mb-1"
            style={{
                transformOrigin: 'bottom left',
                transform: `scale(${counterScale})`,
                width: `${100 / counterScale}%`,
            }}
        >
            <div
                className={`flex items-center gap-2.5 h-full overflow-hidden transition-opacity duration-150 ${
                    visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
            >
                {/* Frame name */}
                <span className={`text-[12px] font-medium shrink-0 ${accentColor}`}>{frame.name}</span>

                {/* URL with globe icon */}
                {shortUrl && (
                    <button
                        onClick={onOpenNewTab}
                        className="flex items-center gap-1.5 min-w-0 group"
                        title={previewUrl || ''}
                    >
                        <GlobeAltIcon className={`w-4 h-4 shrink-0 transition-colors ${isActive ? 'text-blue-400/50 group-hover:text-blue-400' : 'text-[#555] group-hover:text-[#888]'}`} />
                        <span className={`text-[12px] truncate transition-colors ${isActive ? 'text-blue-400/50 group-hover:text-blue-400' : 'text-[#555] group-hover:text-[#888]'}`}>{shortUrl}</span>
                    </button>
                )}

                {/* Spacer — pushes actions to the right, URL truncates into this space */}
                <div className="flex-1 min-w-0" />

                {/* Action icons (inline at normal zoom, collapsed at small zoom) */}
                {!collapsed ? (
                    <div className="flex items-center gap-1 shrink-0">
                        {isDataProject && previewUrl && (
                            <button
                                onClick={() => dataInputRef.current?.click()}
                                disabled={isUpdatingData}
                                className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] transition-colors ${
                                    isUpdatingData
                                        ? 'text-blue-400/50 cursor-not-allowed'
                                        : isActive
                                            ? 'text-blue-400/70 hover:text-blue-300 hover:bg-blue-400/10'
                                            : 'text-[#555] hover:text-blue-400 hover:bg-blue-400/10'
                                }`}
                                title="Replace data file"
                            >
                                <ArrowUpTrayIcon className={`w-3.5 h-3.5 ${isUpdatingData ? 'animate-pulse' : ''}`} />
                                <span>{isUpdatingData ? 'Updating...' : 'Update Data'}</span>
                            </button>
                        )}
                        {previewUrl && (
                            <>
                                <button
                                    onClick={onRestartServer}
                                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] transition-colors ${
                                        isActive
                                            ? 'text-amber-400/70 hover:text-amber-300 hover:bg-amber-400/10'
                                            : 'text-[#555] hover:text-amber-400 hover:bg-amber-400/10'
                                    }`}
                                    title="Restart dev server"
                                >
                                    <BoltIcon className="w-3.5 h-3.5" />
                                    <span>Restart</span>
                                </button>
                                <button onClick={onRefresh} className={iconBtnCls} title="Refresh">
                                    <ArrowPathIcon className="w-4 h-4" />
                                </button>
                                <button onClick={onOpenNewTab} className={iconBtnCls} title="Open in new tab">
                                    <ArrowTopRightOnSquareIcon className="w-4 h-4" />
                                </button>
                            </>
                        )}
                        {canvasStore.frames.length > 1 && (
                            <button onClick={onRemove} className="p-1 rounded-md text-[#555] hover:text-red-400 hover:bg-red-400/10 transition-colors" title="Remove frame">
                                <XMarkIcon className="w-4 h-4" />
                            </button>
                        )}
                    </div>
                ) : (
                    /* Collapsed: 3-dot menu */
                    <button
                        ref={menuBtnRef}
                        onClick={() => menuOpen ? setMenuOpen(false) : openMenu()}
                        className={`p-1 shrink-0 transition-colors ${isActive ? 'text-blue-400/60 hover:text-blue-400' : 'text-[#555] hover:text-[#999]'}`}
                        title="More actions"
                    >
                        <EllipsisVerticalIcon className="w-4 h-4" />
                    </button>
                )}
            </div>

            {/* Dropdown menu — only for collapsed mode, portal to escape overflow */}
            {menuOpen && collapsed && typeof document !== 'undefined' && createPortal(
                <div
                    ref={menuRef}
                    className="fixed z-[9999] bg-[#1e1e1e] rounded-lg shadow-xl shadow-black/50 border border-[#2a2a2a] py-1 min-w-[160px]"
                    style={{ top: menuPos.top, left: menuPos.left }}
                    onPointerDown={e => e.stopPropagation()}
                >
                    {isDataProject && previewUrl && (
                        <button
                            onClick={() => handleMenuAction(() => dataInputRef.current?.click())}
                            disabled={isUpdatingData}
                            className="w-full flex items-center gap-3 px-3 py-1.5 text-[12px] text-[#ccc] hover:bg-[#2a2a2a] hover:text-white transition-colors disabled:opacity-50"
                        >
                            <ArrowUpTrayIcon className="w-3.5 h-3.5" />
                            {isUpdatingData ? 'Updating...' : 'Update Data'}
                        </button>
                    )}
                    {previewUrl && (
                        <>
                            <button
                                onClick={() => handleMenuAction(onRefresh)}
                                className="w-full flex items-center gap-3 px-3 py-1.5 text-[12px] text-[#ccc] hover:bg-[#2a2a2a] hover:text-white transition-colors"
                            >
                                <ArrowPathIcon className="w-3.5 h-3.5" />
                                Refresh
                            </button>
                            <button
                                onClick={() => handleMenuAction(onOpenNewTab)}
                                className="w-full flex items-center gap-3 px-3 py-1.5 text-[12px] text-[#ccc] hover:bg-[#2a2a2a] hover:text-white transition-colors"
                            >
                                <ArrowTopRightOnSquareIcon className="w-3.5 h-3.5" />
                                Open in new tab
                            </button>
                            <button
                                onClick={() => handleMenuAction(onRestartServer)}
                                className="w-full flex items-center gap-3 px-3 py-1.5 text-[12px] text-[#ccc] hover:bg-[#2a2a2a] hover:text-white transition-colors"
                            >
                                <BoltIcon className="w-3.5 h-3.5" />
                                Restart server
                            </button>
                        </>
                    )}
                    {canvasStore.frames.length > 1 && (
                        <button
                            onClick={() => handleMenuAction(onRemove)}
                            className="w-full flex items-center gap-3 px-3 py-1.5 text-[12px] text-red-400 hover:bg-[#2a2a2a] hover:text-red-300 transition-colors"
                        >
                            <XMarkIcon className="w-3.5 h-3.5" />
                            Remove frame
                        </button>
                    )}
                </div>,
                document.body
            )}
        </div>
        </>
    );
});

export default FrameHeader;
