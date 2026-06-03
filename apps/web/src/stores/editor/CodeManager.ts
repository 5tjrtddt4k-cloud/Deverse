import { makeAutoObservable, runInAction } from 'mobx';
import type { EditorEngine } from './EditorEngine';
import type { Action } from '@/types/actions';
import {
    transformCode,
    buildOidMapping,
    hasOids,
    isPathfinderMetadata,
    parseMetadata,
    type OidMapping,
} from '@/lib/parser';

import { SUPPORTED_EXTENSIONS, INCLUDE_DIRS, EXCLUDE_DIRS } from '@/config/editor';

/**
 * CodeManager - Manages source code files and AST transformations
 *
 * This manager is the bridge between actions and source code:
 * - Holds file contents in memory (Map<path, content>)
 * - Holds OID mappings (Map<oid, OidMapping>)
 * - Applies actions by transforming code via AST
 * - Reverts actions for undo (swap before/after)
 * - Saves files via SandboxManager (WebSocket)
 *
 * Flow:
 * - loadFiles() - reads files via WebSocket, builds OID map
 * - applyAction() - transforms code, saves file
 * - revertAction() - swaps before/after, transforms, saves
 *
 * @see visual_editor_architecture.md Section 3.5
 */
export class CodeManager {
    /** Reference to parent EditorEngine for cross-manager communication */
    private engine: EditorEngine;

    // ============================================================================
    // Observable State
    // ============================================================================

    /** File content cache (path → code) */
    files: Map<string, string> = new Map();

    /** OID to source mapping (oid → OidMapping) */
    oidMap: Map<string, OidMapping> = new Map();

    /** Flag indicating if files are being loaded */
    isLoading: boolean = false;

    /** Count of files currently loaded */
    fileCount: number = 0;

    // ============================================================================
    // Configuration
    // ============================================================================

    /** Pending file writes for debouncing */
    private pendingWrites: Map<string, ReturnType<typeof setTimeout>> = new Map();

    /** Batch mode: when open, writes are held in memory until commitBatch() */
    private _batchOpen: boolean = false;

    /** Files marked dirty during an open batch (path → true) */
    private _batchDirty: Set<string> = new Set();

    /** Debounce delay for file writes (ms) - prevents excessive HMR */
    private readonly WRITE_DEBOUNCE_MS = 300;

    /** File extensions to process */
    private readonly SUPPORTED_EXTENSIONS = SUPPORTED_EXTENSIONS;

    /** Directories to include when scanning for files */
    private readonly INCLUDE_DIRS = INCLUDE_DIRS;

    /** Directories to exclude when scanning */
    private readonly EXCLUDE_DIRS = EXCLUDE_DIRS;

    constructor(engine: EditorEngine) {
        this.engine = engine;
        // Cast to avoid TypeScript error with private properties in MobX annotations
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        makeAutoObservable(this, {
            engine: false,
            files: false,
            oidMap: false,
            pendingWrites: false,
        } as any);
    }

    // ============================================================================
    // File Loading
    // ============================================================================

    /**
     * Load all project files and build OID mappings
     * Called during EditorEngine.initProject()
     */
    async loadFiles(): Promise<void> {
        runInAction(() => {
            this.isLoading = true;
            this.files.clear();
            this.oidMap.clear();
        });

        try {
            // Ensure WebSocket is connected before loading files
            if (!this.engine.sandboxManager?.isConnected) {
                console.warn('[CodeManager] WebSocket not connected, waiting...');
                // Give connection a moment to establish (may be in progress)
                await new Promise(r => setTimeout(r, 1000));
                if (!this.engine.sandboxManager?.isConnected) {
                    throw new Error('WebSocket not connected - cannot load files');
                }
            }

            // Get list of files from sandbox
            const fileList = await this.listProjectFiles();

            // Filter to supported JSX/TSX files
            const jsxFiles = fileList.filter((f) => this.shouldProcessFile(f));

            console.log(`[CodeManager] Found ${jsxFiles.length} JSX/TSX files to process`);

            // Load each file
            for (const filePath of jsxFiles) {
                try {
                    await this.loadFile(filePath);
                } catch (error) {
                    console.warn(`[CodeManager] Failed to load file: ${filePath}`, error);
                }
            }

            runInAction(() => {
                this.fileCount = this.files.size;
            });

            console.log(
                `[CodeManager] Loaded ${this.files.size} files, ${this.oidMap.size} OID mappings`
            );
        } catch (error) {
            console.error('[CodeManager] Failed to load files:', error);
            throw error;
        } finally {
            runInAction(() => {
                this.isLoading = false;
            });
        }
    }

    /**
     * Load a single file and build its OID mappings
     *
     * @param filePath - Path to the file to load
     */
    async loadFile(filePath: string): Promise<void> {
        // Read file content from sandbox
        const content = await this.engine.sandboxManager?.readFile(filePath);
        if (!content) {
            console.warn(`[CodeManager] Empty or missing file: ${filePath}`);
            return;
        }

        // Pathfinder mode: files are NEVER modified on load.
        // The Webpack loader injects data-dev-id attributes in memory at build time.
        // Source files on disk stay clean.
        //
        // Backwards compat: if the file already has old-style OIDs in source (existing
        // projects), we still build the OID map so transforms can find elements.
        // We do NOT re-inject or write back the file.

        // Store file content as-is
        runInAction(() => {
            this.files.set(filePath, content);
        });

        // Build OID map only for files that already have old-style OIDs in source.
        // New-style projects (clean source) need no map — location comes from the
        // metadata string itself.
        if (hasOids(content)) {
            this.buildMappingsForFile(filePath, content);
        }
    }

    /**
     * Build OID mappings for a file's content
     */
    private buildMappingsForFile(filePath: string, content: string): void {
        try {
            const mappings = buildOidMapping(content, filePath);
            mappings.forEach((value, key) => {
                this.oidMap.set(key, value);
            });
        } catch (error) {
            console.warn(`[CodeManager] Failed to build OID mapping: ${filePath}`, error);
        }
    }

    // ============================================================================
    // Action Application
    // ============================================================================

    /**
     * Apply an action to the source code
     * Transforms the code and saves to disk
     *
     * @param action - The action to apply
     * @returns True if successful
     */
    async applyAction(action: Action): Promise<boolean> {
        // Get file path from OID mapping or action
        const filePath = this.getFilePathForAction(action);

        if (!filePath) {
            console.warn(`[CodeManager] No file path found for action: ${action.targetOid}`);
            return false;
        }

        // Get current file content
        let currentCode = this.files.get(filePath);

        // If not in cache, try to load it
        if (!currentCode) {
            await this.loadFile(filePath);
            currentCode = this.files.get(filePath);

            if (!currentCode) {
                console.warn(`[CodeManager] Cannot load file: ${filePath}`);
                return false;
            }
        }

        try {
            // Transform code using parser module
            // Note: transformCode expects its own Action type - we cast for compatibility
            // Returns null if transform was blocked (e.g., move to non-existent parent)
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const newCode = transformCode(currentCode, action as any);

            // Check if transform was blocked
            if (newCode === null) {
                console.warn(`[CodeManager] Transform was blocked for ${action.type} action`);
                return false;
            }

            // SAFETY CHECK: Verify the transformed code isn't corrupted
            // If we lost too much content, the transform likely failed catastrophically
            const originalTagCount = (currentCode.match(/<[a-zA-Z]/g) || []).length;
            const newTagCount = (newCode.match(/<[a-zA-Z]/g) || []).length;

            // If we had JSX tags and now have none (or nearly none), block the write
            if (originalTagCount > 3 && newTagCount === 0) {
                console.error(`[CodeManager] BLOCKED: Transform appears to have wiped JSX content (${originalTagCount} → ${newTagCount} tags)`);
                return false;
            }

            // If we lost more than 80% of content, that's suspicious
            if (newCode.length < currentCode.length * 0.2 && currentCode.length > 100) {
                console.error(`[CodeManager] BLOCKED: Transform resulted in massive content loss (${currentCode.length} → ${newCode.length} chars)`);
                return false;
            }

            // Update local cache
            runInAction(() => {
                this.files.set(filePath, newCode);
            });

            // Rebuild OID mappings for this file
            this.rebuildMappingsForFile(filePath, newCode);

            // Store selection for HMR restoration
            this.storeSelectionForHMR();

            // Queue debounced file write (to prevent excessive HMR)
            this.queueFileWrite(filePath);

            console.log(`[CodeManager] Applied ${action.type} action to: ${filePath}`);
            return true;
        } catch (error) {
            console.error(`[CodeManager] Failed to apply action to ${filePath}:`, error);
            return false;
        }
    }

    /**
     * Revert an action (for undo)
     * Creates an inverted action by swapping before/after
     *
     * @param action - The action to revert
     * @returns True if successful
     */
    async revertAction(action: Action): Promise<boolean> {
        // Create inverted action by swapping before and after
        const invertedAction: Action = {
            ...action,
            before: action.after,
            after: action.before,
            description: `Undo: ${action.description}`,
        };

        const result = await this.applyAction(invertedAction);

        if (result) {
            console.log(`[CodeManager] Reverted: ${action.description}`);
        }

        return result;
    }

    // ============================================================================
    // File Write with Debouncing
    // ============================================================================

    /**
     * Queue a debounced file write.
     * Multiple rapid writes to the same file will be coalesced.
     * Reads from this.files at flush time (not closure capture time)
     * to avoid stale content races.
     *
     * During an open batch (beginBatch/commitBatch), writes are held entirely
     * in memory — no timers scheduled — until commitBatch() flushes them all
     * at once. This means N agent file writes produce 1 HMR cycle, not N.
     */
    private queueFileWrite(filePath: string): void {
        if (this._batchOpen) {
            // Batch mode: just mark dirty, don't schedule anything
            this._batchDirty.add(filePath);
            return;
        }

        // Clear any existing pending write for this file
        const existing = this.pendingWrites.get(filePath);
        if (existing) {
            clearTimeout(existing);
        }

        // Schedule new write — read fresh content from cache at flush time
        const timeout = setTimeout(async () => {
            this.pendingWrites.delete(filePath);
            const latestContent = this.files.get(filePath);
            if (latestContent) {
                await this.saveFile(filePath, latestContent);
            }
        }, this.WRITE_DEBOUNCE_MS);

        this.pendingWrites.set(filePath, timeout);
    }

    /**
     * Begin a write batch. While a batch is open, all file writes are held in
     * memory and no disk writes (and therefore no HMR cycles) are triggered.
     *
     * Call commitBatch() to flush all dirty files at once.
     * Call rollbackBatch() to discard without writing.
     *
     * Used by the AI agent pipeline to convert N agent file writes into a single
     * HMR cycle instead of N separate reloads.
     */
    beginBatch(): void {
        if (this._batchOpen) {
            console.warn('[CodeManager] beginBatch() called while batch already open — ignoring');
            return;
        }
        this._batchOpen = true;
        this._batchDirty.clear();
        console.log('[CodeManager] Batch write started');
    }

    /**
     * Commit the current batch: immediately write all dirty files to disk.
     * Triggers a single HMR cycle for all changes accumulated since beginBatch().
     */
    async commitBatch(): Promise<void> {
        if (!this._batchOpen) {
            console.warn('[CodeManager] commitBatch() called with no open batch — ignoring');
            return;
        }

        const dirtyPaths = Array.from(this._batchDirty);
        this._batchOpen = false;
        this._batchDirty.clear();

        if (dirtyPaths.length === 0) {
            console.log('[CodeManager] Batch committed (no dirty files)');
            return;
        }

        console.log(`[CodeManager] Committing batch: ${dirtyPaths.length} file(s)`);

        // Write all dirty files sequentially — SandboxManager handles the WebSocket
        for (const filePath of dirtyPaths) {
            const content = this.files.get(filePath);
            if (content) {
                await this.saveFile(filePath, content);
            }
        }

        console.log('[CodeManager] Batch committed');
    }

    /**
     * Roll back an open batch without writing anything to disk.
     * Use when the agent operation was cancelled or failed.
     */
    rollbackBatch(): void {
        if (!this._batchOpen) return;
        this._batchOpen = false;
        this._batchDirty.clear();
        console.log('[CodeManager] Batch rolled back');
    }

    /**
     * Immediately write a file to disk
     * Injects OIDs before writing if needed
     * Publicly accessible for manual saves from Editor
     */
    async saveFile(filePath: string, content: string): Promise<string> {
        try {
            if (!content || content.trim().length === 0) {
                console.warn(`[CodeManager] Blocked write of empty content to: ${filePath}`);
                return content;
            }

            // Pathfinder mode: save file exactly as-is.
            // The loader injects data-dev-id at build time — we must NOT write those
            // attributes back to disk (that would recreate the old pollution problem).
            await this.engine.sandboxManager?.writeFileImmediate(filePath, content);
            console.log(`[CodeManager] Saved file: ${filePath} (${content.length} bytes)`);

            return content;
        } catch (error) {
            console.error(`[CodeManager] Failed to save file: ${filePath}`, error);
            throw error;
        }
    }

    /**
     * Flush all pending writes immediately
     * Call this before disconnecting or switching projects
     */
    async flushPendingWrites(): Promise<void> {
        const pending = Array.from(this.pendingWrites.entries());

        for (const [filePath, timeout] of pending) {
            clearTimeout(timeout);
            this.pendingWrites.delete(filePath);

            const content = this.files.get(filePath);
            if (content) {
                await this.saveFile(filePath, content);
            }
        }
    }

    // ============================================================================
    // OID Mapping Management
    // ============================================================================

    /**
     * Rebuild OID mappings for a specific file
     * Removes old mappings and creates new ones
     */
    private rebuildMappingsForFile(filePath: string, content: string): void {
        // Remove old mappings for this file
        for (const [oid, mapping] of this.oidMap) {
            if (mapping.filePath === filePath) {
                this.oidMap.delete(oid);
            }
        }

        // Build new mappings
        this.buildMappingsForFile(filePath, content);
    }

    /**
     * Get file path for an action.
     *
     * Priority order:
     * 1. action.filePath (explicit — ActionManager sets this via enrichAction)
     * 2. New-style OID: parse filePath from "src/app/page.tsx:42:8"
     * 3. Old-style OID: look up in oidMap (backwards compat)
     */
    private getFilePathForAction(action: Action): string | undefined {
        // Prefer action's explicit filePath
        if (action.filePath) {
            return action.filePath;
        }

        // New-style Pathfinder OID — filePath is encoded in the metadata string
        if (isPathfinderMetadata(action.targetOid)) {
            const loc = parseMetadata(action.targetOid);
            if (loc) {
                return loc.filePath.startsWith('frontend/')
                    ? loc.filePath
                    : `frontend/${loc.filePath}`;
            }
        }

        // Fall back to OID mapping lookup (old-style hash OIDs)
        const mapping = this.oidMap.get(action.targetOid);
        return mapping?.filePath;
    }

    // ============================================================================
    // Public Getters
    // ============================================================================

    /**
     * Get file content by path
     */
    getFile(filePath: string): string | undefined {
        return this.files.get(filePath);
    }

    /**
     * Get OID mapping
     */
    getOidMapping(oid: string): OidMapping | undefined {
        return this.oidMap.get(oid);
    }

    /**
     * Get file path for an OID
     */
    getFilePathForOid(oid: string): string | undefined {
        return this.oidMap.get(oid)?.filePath;
    }

    /**
     * Get all loaded file paths
     */
    get filePaths(): string[] {
        return Array.from(this.files.keys());
    }

    /**
     * Check if a file is loaded
     */
    hasFile(filePath: string): boolean {
        return this.files.has(filePath);
    }

    // ============================================================================
    // File Reload
    // ============================================================================

    /**
     * Reload a specific file (after external changes)
     */
    async reloadFile(filePath: string): Promise<void> {
        // Remove old mappings for this file
        for (const [oid, mapping] of this.oidMap) {
            if (mapping.filePath === filePath) {
                this.oidMap.delete(oid);
            }
        }

        // Remove from cache
        this.files.delete(filePath);

        // Reload
        await this.loadFile(filePath);
        console.log(`[CodeManager] Reloaded: ${filePath}`);
    }

    /**
     * Clear all cached files and mappings
     */
    clear(): void {
        runInAction(() => {
            this.files.clear();
            this.oidMap.clear();
            this.fileCount = 0;
        });

        // Cancel pending writes
        for (const timeout of this.pendingWrites.values()) {
            clearTimeout(timeout);
        }
        this.pendingWrites.clear();

        console.log('[CodeManager] Cleared all files and mappings');
    }

    // ============================================================================
    // Helper Methods
    // ============================================================================

    /**
     * Flatten a file tree into an array of file paths
     * Recursively traverses the tree and collects all file paths
     * 
     * @param node - The file tree node to flatten
     * @returns Array of file paths
     */
    private flattenFileTree(node: { name: string; path: string; type: string; children?: any[] }): string[] {
        const paths: string[] = [];

        if (node.type === 'file') {
            // It's a file - add its path, stripping leading slashes
            const cleanPath = node.path.replace(/^\/+/, '');
            paths.push(cleanPath);
        } else if (node.type === 'directory' && node.children) {
            // It's a directory - recurse into children
            for (const child of node.children) {
                paths.push(...this.flattenFileTree(child));
            }
        }

        return paths;
    }

    /**
     * Get list of project files from sandbox
     * Handles both flat array response and tree structure response
     */
    private async listProjectFiles(): Promise<string[]> {
        // Check if the method exists
        if (typeof this.engine.sandboxManager?.listFiles !== 'function') {
            console.log('[CodeManager] listFiles() not available - using stub mode');
            return [];
        }

        try {
            const response = await this.engine.sandboxManager.listFiles('.');

            // Check if response is an object with 'files' array (SandboxManager format)
            if (response && typeof response === 'object' && Array.isArray((response as any).files)) {
                return (response as any).files;
            }

            // Check if response is already an array of strings (flat list)
            if (Array.isArray(response) && response.length > 0 && typeof response[0] === 'string') {
                return response;
            }

            // Check if response is a tree structure (FileNode)
            if (response && typeof response === 'object' && 'type' in response) {
                console.log('[CodeManager] Received file tree, flattening...');
                return this.flattenFileTree(response as any);
            }

            // If it's an array of FileNode objects, flatten each
            if (Array.isArray(response) && response.length > 0 && typeof response[0] === 'object') {
                console.log('[CodeManager] Received array of file nodes, flattening...');
                const allPaths: string[] = [];
                for (const node of response) {
                    allPaths.push(...this.flattenFileTree(node as unknown as { name: string; path: string; type: string; children?: any[] }));
                }
                return allPaths;
            }

            console.log('[CodeManager] Empty or unknown response format from listFiles');
            return [];
        } catch (error) {
            console.error('[CodeManager] Failed to list files:', error);
            return [];
        }
    }

    /**
     * Check if a file should be processed
     */
    private shouldProcessFile(filePath: string): boolean {
        // Check extension
        const hasValidExtension = this.SUPPORTED_EXTENSIONS.some((ext) =>
            filePath.endsWith(ext)
        );
        if (!hasValidExtension) return false;

        // Check if in included directory (start of path or subdirectory)
        // Normalize path by removing leading slash for check
        const cleanPath = filePath.replace(/^\//, '');
        const isInIncludedDir = this.INCLUDE_DIRS.some((dir) =>
            cleanPath.startsWith(dir) || cleanPath.includes('/' + dir)
        );
        if (!isInIncludedDir) return false;

        // Check if not in excluded directory
        const isInExcludedDir = this.EXCLUDE_DIRS.some((dir) => filePath.includes(dir));
        if (isInExcludedDir) return false;

        return true;
    }

    /** Timeout for HMR selection restoration (5 seconds) */
    private readonly HMR_SELECTION_TIMEOUT_MS = 5000;

    /**
     * Store current selection for HMR restoration
     * After file save, HMR will reload the iframe and we need to restore selection
     */
    private storeSelectionForHMR(): void {
        const selectedOids = this.engine.selectionManager?.selectedOids;
        if (selectedOids && selectedOids.length > 0) {
            try {
                localStorage.setItem('deverse-pending-selection', JSON.stringify({
                    oids: selectedOids,
                    timestamp: Date.now(),
                }));
                console.log('[CodeManager] Stored selection for HMR:', selectedOids);
            } catch {
                // localStorage might not be available in SSR
            }
        }
    }

    /**
     * Restore selection after HMR (called from FrameManager on reconnect)
     * Only restores if within 5 seconds of storage to prevent stale restoration
     * 
     * @param availableOids - Set of OIDs that exist in the new DOM tree
     * @returns Array of valid OIDs to restore, or null if none
     */
    restoreSelectionFromHMR(availableOids?: Set<string>): string[] | null {
        try {
            const stored = localStorage.getItem('deverse-pending-selection');
            if (!stored) return null;

            const { oids, timestamp } = JSON.parse(stored);
            localStorage.removeItem('deverse-pending-selection');

            // Check if within freshness timeout (5 seconds)
            if (Date.now() - timestamp > this.HMR_SELECTION_TIMEOUT_MS) {
                console.log('[CodeManager] HMR selection expired (> 5s)');
                return null;
            }

            // Filter to only OIDs that still exist in the DOM
            if (availableOids) {
                const validOids = (oids as string[]).filter(oid => availableOids.has(oid));
                if (validOids.length > 0) {
                    console.log('[CodeManager] Restoring HMR selection:', validOids);
                    return validOids;
                }
                console.log('[CodeManager] No valid OIDs found for HMR restore');
                return null;
            }

            return oids;
        } catch {
            // Ignore errors
            localStorage.removeItem('deverse-pending-selection');
        }
        return null;
    }
}
