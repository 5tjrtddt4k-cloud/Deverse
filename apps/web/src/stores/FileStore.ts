import { makeAutoObservable } from 'mobx';
import type { FileNode, FileContent } from '@/types/editor';
import type { RootStore } from './RootStore';

export class FileStore {
    rootStore: RootStore;

    // Current project ID — used to scope persistence and detect project switches
    currentProjectId: string | null = null;

    // File tree from WebSocket
    fileTree: FileNode | null = null;

    // Open files (tabs)
    openFiles: string[] = [];

    // Currently active file path
    activeFile: string | null = null;

    // Current open file content
    openFileContent: FileContent | null = null;

    // File content cache for quick switching
    fileContents: Map<string, FileContent> = new Map();

    // Tracks files with unsaved user edits — external updates (poll/websocket/agent)
    // are blocked for dirty files to prevent overwriting in-progress edits.
    dirtyFiles: Set<string> = new Set();

    // Loading states
    isConnected: boolean = false;
    isLoading: boolean = false;
    error: string | null = null;

    constructor(rootStore: RootStore) {
        this.rootStore = rootStore;
        makeAutoObservable(this);
    }

    /**
     * Set the active project context. Scopes tab persistence to this project.
     * If the project changed, resets stale state (old tabs, tree, cached content).
     */
    setProjectContext(projectId: string): void {
        if (this.currentProjectId === projectId) return;

        // Project changed — clear stale state from previous project
        if (this.currentProjectId !== null) {
            this.reset();
        }

        this.currentProjectId = projectId;

        // Restore persisted tabs for this project
        if (typeof window !== 'undefined') {
            try {
                const saved = localStorage.getItem(`FileStore_${projectId}`);
                if (saved) {
                    const parsed = JSON.parse(saved);
                    if (parsed.openFiles) this.openFiles = parsed.openFiles;
                    if (parsed.activeFile) this.activeFile = parsed.activeFile;
                }
            } catch {
                // Corrupt data — ignore
            }
        }
    }

    /**
     * Persist open tabs to localStorage, scoped to current project.
     */
    private persistTabs(): void {
        if (!this.currentProjectId || typeof window === 'undefined') return;
        try {
            localStorage.setItem(`FileStore_${this.currentProjectId}`, JSON.stringify({
                openFiles: this.openFiles,
                activeFile: this.activeFile,
            }));
        } catch {
            // Storage full or unavailable — ignore
        }
    }

    // Connection state
    setConnected(connected: boolean) {
        this.isConnected = connected;
    }

    setLoading(loading: boolean) {
        this.isLoading = loading;
    }

    setError(error: string | null) {
        this.error = error;
    }

    // File tree actions
    setFileTree(tree: FileNode | null) {
        this.fileTree = tree;
    }

    // File operations
    openFile(path: string) {
        const normalizedPath = path.replace(/\/+/g, '/');
        if (!this.openFiles.includes(normalizedPath)) {
            this.openFiles.push(normalizedPath);
        }
        this.activeFile = normalizedPath;

        // Check if we have cached content
        const cached = this.fileContents.get(normalizedPath);
        if (cached) {
            this.openFileContent = cached;
        }

        this.persistTabs();
    }

    closeFile(path: string) {
        const index = this.openFiles.indexOf(path);
        if (index > -1) {
            this.openFiles.splice(index, 1);
            // If closing active file, switch to another
            if (this.activeFile === path) {
                this.activeFile = this.openFiles[Math.max(0, index - 1)] || null;
                // Update content to new active file
                if (this.activeFile) {
                    const cached = this.fileContents.get(this.activeFile);
                    this.openFileContent = cached || null;
                } else {
                    this.openFileContent = null;
                }
            }
            // Remove from cache and clear dirty state
            this.fileContents.delete(path);
            this.dirtyFiles.delete(path);
            this.persistTabs();
        }
    }

    setActiveFile(path: string) {
        const normalizedPath = path.replace(/\/+/g, '/');
        if (this.openFiles.some(f => f.replace(/\/+/g, '/') === normalizedPath)) {
            this.activeFile = normalizedPath;
            const cached = this.fileContents.get(normalizedPath);
            if (cached) {
                this.openFileContent = cached;
            }
            this.persistTabs();
        }
    }

    setFileContent(content: FileContent) {
        const normalizedContentPath = content.path.replace(/\/+/g, '/');
        const normalizedActiveFile = this.activeFile?.replace(/\/+/g, '/');

        // Don't overwrite files the user is actively editing — the poll or agent
        // may have a stale/different version, but user edits take priority until saved.
        if (this.dirtyFiles.has(normalizedContentPath)) return;

        this.fileContents.set(normalizedContentPath, content);

        // Always update openFileContent if this is for the active file
        if (normalizedActiveFile === normalizedContentPath) {
            this.openFileContent = content;
            // Also normalize the activeFile path
            this.activeFile = normalizedContentPath;
        }
    }

    updateFileContent(path: string, newContent: string) {
        const existing = this.fileContents.get(path);
        if (existing) {
            const updated = { ...existing, content: newContent };
            this.fileContents.set(path, updated);
            if (this.activeFile === path) {
                this.openFileContent = updated;
            }
            // Mark as dirty: user has unsaved edits, block external overwrites
            this.dirtyFiles.add(path);
        }
    }

    clearDirty(path: string) {
        this.dirtyFiles.delete(path);
    }

    getFileContent(path: string): FileContent | undefined {
        return this.fileContents.get(path);
    }

    closeAllFiles() {
        this.openFiles = [];
        this.activeFile = null;
        this.openFileContent = null;
        this.fileContents.clear();
        this.dirtyFiles.clear();
        this.persistTabs();
    }

    closeSavedFiles() {
        const unsaved = this.openFiles.filter(f => this.dirtyFiles.has(f));
        const closed = this.openFiles.filter(f => !this.dirtyFiles.has(f));

        // Remove cached content for closed files
        for (const path of closed) {
            this.fileContents.delete(path);
        }

        this.openFiles = unsaved;

        // Fix active file
        if (this.activeFile && !unsaved.includes(this.activeFile)) {
            this.activeFile = unsaved[0] || null;
            this.openFileContent = this.activeFile
                ? this.fileContents.get(this.activeFile) || null
                : null;
        }

        this.persistTabs();
    }

    // Toggle folder open state (UI only)
    toggleFolder(path: string) {
        if (!this.fileTree) return;

        const toggleNode = (node: FileNode): boolean => {
            if (node.path === path && node.type === 'directory') {
                node.isOpen = !node.isOpen;
                return true;
            }
            if (node.children) {
                for (const child of node.children) {
                    if (toggleNode(child)) return true;
                }
            }
            return false;
        };

        toggleNode(this.fileTree);
    }

    // Clear all state
    reset() {
        this.fileTree = null;
        this.openFiles = [];
        this.activeFile = null;
        this.openFileContent = null;
        this.fileContents.clear();
        this.dirtyFiles.clear();
        this.isConnected = false;
        this.isLoading = false;
        this.error = null;
    }
}
