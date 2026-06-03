'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { observer } from 'mobx-react-lite';
import { useProjectStore } from '@/stores';
import axiosInstance from '@/libs/axios';
import {
    PhotoIcon,
    PlusIcon,
    TrashIcon,
    ClipboardDocumentIcon,
    ArrowUpTrayIcon,
    XMarkIcon,
} from '@heroicons/react/24/outline';
import { toast } from 'sonner';

const ACCEPTED_TYPES = '.jpg,.jpeg,.png,.gif,.webp,.svg,.ico';
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB

function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const AssetsPanel = observer(() => {
    const projectStore = useProjectStore();
    const projectId = projectStore.project?.id;

    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isDragOver, setIsDragOver] = useState(false);
    const [deletingAsset, setDeletingAsset] = useState<string | null>(null);
    const [thumbnailUrls, setThumbnailUrls] = useState<Record<string, string>>({});

    // Fetch assets when project changes
    useEffect(() => {
        if (projectId) {
            projectStore.fetchAssets(projectId);
        }
    }, [projectId]);

    // Load thumbnails via axios (carries auth Bearer token)
    useEffect(() => {
        if (!projectId) return;

        const controllers: AbortController[] = [];

        projectStore.assets.forEach((asset) => {
            // Skip if we already have this URL cached
            if (thumbnailUrls[asset.name]) return;

            const controller = new AbortController();
            controllers.push(controller);

            axiosInstance
                .get(`/api/projects/${projectId}/assets/files/${asset.name}`, {
                    responseType: 'blob',
                    signal: controller.signal,
                })
                .then((res) => {
                    const objectUrl = URL.createObjectURL(res.data);
                    setThumbnailUrls((prev) => ({ ...prev, [asset.name]: objectUrl }));
                })
                .catch(() => {
                    // Silently fail — thumbnail just won't show
                });
        });

        return () => {
            controllers.forEach((c) => c.abort());
        };
    }, [projectId, projectStore.assets.length]);

    // Clean up object URLs on unmount
    useEffect(() => {
        return () => {
            Object.values(thumbnailUrls).forEach(URL.revokeObjectURL);
        };
    }, []);

    const handleFiles = useCallback(
        async (files: FileList | File[]) => {
            if (!projectId) return;

            for (const file of Array.from(files)) {
                if (file.size > MAX_SIZE) {
                    toast.error(`${file.name} is too large (max 5 MB)`);
                    continue;
                }

                try {
                    await projectStore.uploadAsset(projectId, file);
                    toast.success(`Uploaded ${file.name}`);
                } catch (err: any) {
                    toast.error(err.message || `Failed to upload ${file.name}`);
                }
            }
        },
        [projectId, projectStore],
    );

    const handleDrop = useCallback(
        (e: React.DragEvent) => {
            e.preventDefault();
            setIsDragOver(false);
            if (e.dataTransfer.files.length > 0) {
                handleFiles(e.dataTransfer.files);
            }
        },
        [handleFiles],
    );

    const handleDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragOver(true);
    }, []);

    const handleDragLeave = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragOver(false);
    }, []);

    const handleCopyPath = useCallback((path: string, name: string) => {
        navigator.clipboard.writeText(path).then(() => {
            toast.success(`Copied ${name} path`);
        });
    }, []);

    const handleDelete = useCallback(
        async (filename: string) => {
            if (!projectId) return;
            try {
                // Revoke the object URL before deleting
                if (thumbnailUrls[filename]) {
                    URL.revokeObjectURL(thumbnailUrls[filename]);
                    setThumbnailUrls((prev) => {
                        const next = { ...prev };
                        delete next[filename];
                        return next;
                    });
                }
                await projectStore.deleteAsset(projectId, filename);
                toast.success(`Deleted ${filename}`);
            } catch (err: any) {
                toast.error(err.message || 'Delete failed');
            } finally {
                setDeletingAsset(null);
            }
        },
        [projectId, projectStore, thumbnailUrls],
    );

    const assets = projectStore.assets;
    const isLoading = projectStore.isLoadingAssets;
    const isUploading = projectStore.isUploadingAsset;

    return (
        <div className="flex flex-col h-full">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#2a2a2a]">
                <h3 className="text-[#e0e0e0] text-[13px] font-medium tracking-wide">
                    Assets
                </h3>
                <button
                    onClick={() => fileInputRef.current?.click()}
                    className="p-1 text-[#666] hover:text-white hover:bg-[#333] rounded transition-colors"
                    title="Upload image"
                >
                    <PlusIcon className="w-4 h-4" />
                </button>
            </div>

            {/* Hidden file input */}
            <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_TYPES}
                multiple
                className="hidden"
                onChange={(e) => {
                    if (e.target.files?.length) {
                        handleFiles(e.target.files);
                        e.target.value = '';
                    }
                }}
            />

            <div className="flex-1 overflow-y-auto p-3 space-y-3">
                {/* Drop zone */}
                <div
                    onClick={() => fileInputRef.current?.click()}
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    className={`
                        relative flex flex-col items-center justify-center gap-2 py-5 px-4
                        border border-dashed rounded-lg cursor-pointer
                        transition-all duration-200 group
                        ${isDragOver
                            ? 'border-blue-500/70 bg-blue-500/8'
                            : 'border-[#333] hover:border-[#555] bg-transparent hover:bg-[#1e1e1e]'
                        }
                    `}
                >
                    {isUploading ? (
                        <>
                            <div className="w-5 h-5 border-2 border-[#555] border-t-blue-500 rounded-full animate-spin" />
                            <span className="text-[11px] text-[#888]">Uploading…</span>
                        </>
                    ) : (
                        <>
                            <ArrowUpTrayIcon
                                className={`w-5 h-5 transition-colors duration-200 ${
                                    isDragOver ? 'text-blue-400' : 'text-[#555] group-hover:text-[#888]'
                                }`}
                            />
                            <span
                                className={`text-[11px] transition-colors duration-200 ${
                                    isDragOver ? 'text-blue-400' : 'text-[#555] group-hover:text-[#888]'
                                }`}
                            >
                                Drop images or click to upload
                            </span>
                        </>
                    )}
                </div>

                {/* Loading state */}
                {isLoading && assets.length === 0 && (
                    <div className="flex items-center justify-center py-6">
                        <div className="w-5 h-5 border-2 border-[#333] border-t-[#888] rounded-full animate-spin" />
                    </div>
                )}

                {/* Empty state */}
                {!isLoading && assets.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-6 px-4">
                        <div className="w-10 h-10 rounded-lg bg-[#222] flex items-center justify-center mb-2">
                            <PhotoIcon className="w-5 h-5 text-[#444]" />
                        </div>
                        <p className="text-[#555] text-[11px] text-center">
                            No assets yet
                        </p>
                    </div>
                )}

                {/* Image grid */}
                {assets.length > 0 && (
                    <>
                        <div className="flex items-center gap-2 px-1">
                            <span className="text-[11px] text-[#555] font-medium uppercase tracking-wider">
                                Images
                            </span>
                            <span className="text-[11px] text-[#444]">
                                ({assets.length})
                            </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            {assets.map((asset) => (
                                <div
                                    key={asset.name}
                                    className="group relative aspect-square rounded-md overflow-hidden bg-[#1e1e1e] border border-[#2a2a2a] hover:border-[#444] transition-colors"
                                >
                                    {/* Thumbnail */}
                                    {thumbnailUrls[asset.name] ? (
                                        <img
                                            src={thumbnailUrls[asset.name]}
                                            alt={asset.name}
                                            className="w-full h-full object-cover"
                                            draggable={false}
                                        />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center">
                                            <PhotoIcon className="w-6 h-6 text-[#333]" />
                                        </div>
                                    )}

                                    {/* Hover overlay */}
                                    <div className="absolute inset-0 bg-black/70 opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex flex-col justify-between p-2">
                                        {/* Delete confirm overlay */}
                                        {deletingAsset === asset.name ? (
                                            <div className="absolute inset-0 bg-black/90 flex flex-col items-center justify-center gap-2 p-2 z-10">
                                                <span className="text-[10px] text-[#ccc] text-center">
                                                    Delete?
                                                </span>
                                                <div className="flex gap-2">
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleDelete(asset.name);
                                                        }}
                                                        className="px-2.5 py-1 text-[10px] bg-red-600 hover:bg-red-500 text-white rounded transition-colors"
                                                    >
                                                        Delete
                                                    </button>
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setDeletingAsset(null);
                                                        }}
                                                        className="px-2.5 py-1 text-[10px] bg-[#333] hover:bg-[#444] text-[#ccc] rounded transition-colors"
                                                    >
                                                        Cancel
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <>
                                                {/* Actions */}
                                                <div className="flex justify-end gap-1">
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleCopyPath(asset.path, asset.name);
                                                        }}
                                                        className="p-1 rounded bg-[#333]/80 hover:bg-[#555] text-[#ccc] hover:text-white transition-colors"
                                                        title="Copy path"
                                                    >
                                                        <ClipboardDocumentIcon className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setDeletingAsset(asset.name);
                                                        }}
                                                        className="p-1 rounded bg-[#333]/80 hover:bg-red-600/80 text-[#ccc] hover:text-white transition-colors"
                                                        title="Delete"
                                                    >
                                                        <TrashIcon className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>

                                                {/* File info */}
                                                <div className="mt-auto">
                                                    <p className="text-[10px] text-white truncate leading-tight">
                                                        {asset.name}
                                                    </p>
                                                    <p className="text-[9px] text-[#888] leading-tight mt-0.5">
                                                        {formatSize(asset.size)}
                                                    </p>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>
        </div>
    );
});

export default AssetsPanel;
