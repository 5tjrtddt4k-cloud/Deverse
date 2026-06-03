'use client';

import { useEffect, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { useFileStore, useProjectStore } from '@/stores';
import { useEditorEngine } from '@/stores/editor';
import {
    FolderIcon,
    FolderOpenIcon,
    DocumentIcon,
    PhotoIcon,
    ChevronRightIcon,
    ChevronDownIcon,
    ArrowPathIcon,
    ExclamationCircleIcon,
} from '@heroicons/react/24/outline';
import type { FileNode } from '@/types/editor';

interface FileNodeProps {
    node: FileNode;
    depth: number;
    onFileClick: (path: string) => void;
}

const FileNodeItem = observer(({ node, depth, onFileClick }: FileNodeProps) => {
    const fileStore = useFileStore();
    const isFolder = node.type === 'directory';
    const isOpen = node.isOpen ?? false; // Default collapsed
    const isActive = fileStore.activeFile === node.path;

    const handleClick = () => {
        if (isFolder) {
            fileStore.toggleFolder(node.path);
        } else {
            onFileClick(node.path);
        }
    };

    const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico', '.bmp', '.avif'];

    const getFileIcon = (name: string) => {
        const lower = name.toLowerCase();
        if (lower.endsWith('.tsx') || lower.endsWith('.ts')) {
            return <span className="text-blue-400 text-[10px] font-medium">TS</span>;
        }
        if (lower.endsWith('.jsx') || lower.endsWith('.js')) {
            return <span className="text-yellow-400 text-[10px] font-medium">JS</span>;
        }
        if (lower.endsWith('.css') || lower.endsWith('.scss')) {
            return <span className="text-purple-400 text-[10px] font-medium">CSS</span>;
        }
        if (lower.endsWith('.json')) {
            return <span className="text-yellow-400 text-[10px] font-medium">{'{}'}</span>;
        }
        if (lower.endsWith('.py')) {
            return <span className="text-green-400 text-[10px] font-medium">PY</span>;
        }
        if (lower.endsWith('.md')) {
            return <span className="text-gray-400 text-[10px] font-medium">MD</span>;
        }
        if (lower.endsWith('.html')) {
            return <span className="text-orange-400 text-[10px] font-medium">HTML</span>;
        }
        if (IMAGE_EXTS.some(ext => lower.endsWith(ext))) {
            return <PhotoIcon className="w-4 h-4 text-emerald-400" />;
        }
        return <DocumentIcon className="w-4 h-4 text-[#666]" />;
    };

    return (
        <div>
            <div
                onClick={handleClick}
                className={`flex items-center gap-1 py-[2px] cursor-pointer text-[13px] transition-colors ${isActive
                    ? 'bg-[#37373d] text-white'
                    : 'text-[#cccccc] hover:bg-[#2a2d2e]'
                    }`}
                style={{ paddingLeft: `${depth * 16 + 8}px` }}
            >
                {isFolder ? (
                    <>
                        {isOpen ? (
                            <ChevronDownIcon className="w-3 h-3 flex-shrink-0" />
                        ) : (
                            <ChevronRightIcon className="w-3 h-3 flex-shrink-0" />
                        )}
                        {isOpen ? (
                            <FolderOpenIcon className="w-4 h-4 text-yellow-500 flex-shrink-0" />
                        ) : (
                            <FolderIcon className="w-4 h-4 text-yellow-500 flex-shrink-0" />
                        )}
                    </>
                ) : (
                    <span className="w-3" />
                )}
                {!isFolder && (
                    <span className="w-4 h-4 flex items-center justify-center flex-shrink-0">
                        {getFileIcon(node.name)}
                    </span>
                )}
                <span className="truncate">{node.name}</span>
            </div>
            {isFolder && isOpen && node.children?.map((child) => (
                <FileNodeItem
                    key={child.path}
                    node={child}
                    depth={depth + 1}
                    onFileClick={onFileClick}
                />
            ))}
        </div>
    );
});

const FileExplorer = observer(() => {
    const fileStore = useFileStore();
    const projectStore = useProjectStore();
    const engine = useEditorEngine();
    const projectId = projectStore.project?.id || null;

    const [loading, setLoading] = useState(false);
    const [localError, setLocalError] = useState<string | null>(null);

    // Initial load and connection — only fetch tree if not already loaded
    useEffect(() => {
        if (!projectId) return;

        const init = async () => {
            // Connect if not already connected
            if (engine.sandboxManager.status !== 'connected') {
                setLoading(true);
                try {
                    await engine.sandboxManager.connect(projectId);
                } catch (err: any) {
                    console.error('Failed to connect sandbox:', err);
                    setLocalError(err.message || 'Failed to connect');
                    setLoading(false);
                    return;
                }
            }

            // Only fetch tree if we don't have one yet (preserves isOpen states on tab switch)
            if (!fileStore.fileTree) {
                setLoading(true);
                try {
                    const tree = await engine.sandboxManager.listFiles('/');
                    fileStore.setFileTree(tree);
                    setLocalError(null);
                } catch (err: any) {
                    console.error('Failed to load file tree:', err);
                    setLocalError(err.message || 'Failed to load files');
                } finally {
                    setLoading(false);
                }
            }

            // Restore active file content if it was persisted but cache is empty
            if (fileStore.activeFile && !fileStore.openFileContent) {
                try {
                    const content = await engine.sandboxManager.readFile(fileStore.activeFile);
                    if (content) {
                        fileStore.setFileContent({
                            path: fileStore.activeFile,
                            content: typeof content === 'string' ? content : (content as any).content || '',
                            language: fileStore.activeFile.split('.').pop() || 'plaintext',
                        });
                    }
                } catch {
                    // Silently fail — file may have been deleted
                }
            }
        };

        if (engine.sandboxManager) {
            init();
        }
    }, [projectId, engine, fileStore]);

    const refreshFileTree = async () => {
        if (!projectId) return;
        setLoading(true);
        try {
            const tree = await engine.sandboxManager.listFiles('/');
            fileStore.setFileTree(tree);
        } catch (err) {
            console.error('Failed to refresh tree:', err);
        } finally {
            setLoading(false);
        }
    };

    // Image extensions that should be previewed instead of opened in Monaco
    const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico', '.bmp', '.avif']);

    const isImageFile = (filePath: string) => {
        const ext = filePath.substring(filePath.lastIndexOf('.')).toLowerCase();
        return IMAGE_EXTENSIONS.has(ext);
    };

    // Handle file click - read file content
    const handleFileClick = async (path: string) => {
        console.log('📂 handleFileClick called with path:', path);
        fileStore.openFile(path);

        // For image files, set a special marker instead of reading via WebSocket
        if (isImageFile(path)) {
            fileStore.setFileContent({
                path,
                content: '__IMAGE_PREVIEW__',
                language: 'image',
            });
            return;
        }

        fileStore.setLoading(true);
        try {
            // Use SandboxManager to read file
            const content = await engine.sandboxManager.readFile(path);
            console.log('📂 readFile returned:', content);

            if (content) {
                fileStore.setFileContent({
                    path: path,
                    content: typeof content === 'string' ? content : (content as any).content || '',
                    language: path.split('.').pop() || 'plaintext'
                });
                console.log('📂 Store updated via SandboxManager');
            }
        } catch (e) {
            console.error('❌ Failed to read file:', e);
        } finally {
            fileStore.setLoading(false);
        }
    };

    // Loading state
    if (!projectId) {
        return (
            <div className="p-3">
                <h3 className="text-white text-[13px] font-medium mb-3 px-2">Files</h3>
                <p className="text-[#666] text-[12px] px-2">No project loaded</p>
            </div>
        );
    }

    // Connection pending
    const isConnected = engine.sandboxManager.status === 'connected';
    if (!isConnected && !localError && engine.sandboxManager.status !== 'error') {
        return (
            <div className="p-3">
                <h3 className="text-white text-[13px] font-medium mb-3 px-2">Files</h3>
                <div className="flex items-center gap-2 px-2 text-[#888] text-[12px]">
                    <ArrowPathIcon className="w-4 h-4 animate-spin" />
                    <span>Connecting...</span>
                </div>
            </div>
        );
    }

    // Error state
    if (localError || engine.sandboxManager.status === 'error') {
        return (
            <div className="p-3">
                <h3 className="text-white text-[13px] font-medium mb-3 px-2">Files</h3>
                <div className="flex items-center gap-2 px-2 text-red-400 text-[12px]">
                    <ExclamationCircleIcon className="w-4 h-4" />
                    <span>{localError || engine.sandboxManager.error || 'Connection error'}</span>
                </div>
            </div>
        );
    }

    // Get tree from store (includes UI state like isOpen)
    const tree = fileStore.fileTree;

    return (
        <div className="p-3">
            <div className="flex items-center justify-between mb-3 px-2">
                <h3 className="text-white text-[13px] font-medium">Files</h3>
                <button
                    onClick={() => refreshFileTree()}
                    className="text-[#666] hover:text-white transition-colors"
                    title="Refresh file tree"
                >
                    <ArrowPathIcon className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
            </div>
            <div className="space-y-0.5">
                {tree?.children?.map((node) => (
                    <FileNodeItem
                        key={node.path}
                        node={node}
                        depth={0}
                        onFileClick={handleFileClick}
                    />
                ))}
                {(!tree || !tree.children?.length) && (
                    <p className="text-[#666] text-[12px] px-2">Empty workspace</p>
                )}
            </div>
        </div>
    );
});

export default FileExplorer;
