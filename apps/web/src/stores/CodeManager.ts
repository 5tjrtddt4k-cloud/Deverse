import { makeAutoObservable, runInAction } from 'mobx';
import type { Action } from '@/types/actions';
import type { OidMapping } from '@/lib/parser';
import type { RootStore } from './RootStore';

/**
 * CodeManager - MobX store for source code and OID mappings
 * 
 * Manages:
 * - File content cache
 * - OID to source location mappings
 * - Code transformations
 * 
 * Note: This is a lightweight version for Week 3-4.
 * Full implementation with WebSocket file operations in Week 5-6.
 */
export class CodeManager {
    rootStore: RootStore;

    // File content cache (path → content)
    files: Map<string, string> = new Map();

    // OID to source mapping (oid → mapping info)
    oidMap: Map<string, OidMapping> = new Map();

    // Pending file writes (for debouncing)
    pendingWrites: Map<string, NodeJS.Timeout> = new Map();

    // Write debounce delay (ms)
    writeDebounceMs: number = 500;

    constructor(rootStore: RootStore) {
        this.rootStore = rootStore;
        makeAutoObservable(this, {
            rootStore: false,
            files: false,
            oidMap: false,
            pendingWrites: false,
        });
    }

    // ============================================================================
    // File Operations
    // ============================================================================

    /**
     * Get file content from cache
     */
    getFile(filePath: string): string | undefined {
        return this.files.get(filePath);
    }

    /**
     * Set file content in cache
     */
    setFile(filePath: string, content: string) {
        this.files.set(filePath, content);
    }

    /**
     * Load a file and build OID mappings
     * Note: Full implementation will use WebSocket/SandboxManager
     */
    async loadFile(filePath: string): Promise<string | null> {
        // For now, just return cached content
        // Full implementation in Week 5-6 will fetch via WebSocket
        const content = this.files.get(filePath);

        if (content) {
            // Build OID mappings
            try {
                const { buildOidMapping } = await import('@/lib/parser');
                const mappings = buildOidMapping(content, filePath);
                mappings.forEach((value, key) => {
                    this.oidMap.set(key, value);
                });
            } catch (error) {
                console.error('[CodeManager] Failed to build OID mapping:', error);
            }
        }

        return content || null;
    }

    // ============================================================================
    // Action Application
    // ============================================================================

    /**
     * Apply an action to the source code
     * Transforms code and queues file write
     */
    async applyAction(action: Action): Promise<boolean> {
        // Find file path from OID mapping
        const mapping = this.oidMap.get(action.targetOid);

        if (!mapping) {
            console.warn(`[CodeManager] No mapping found for OID: ${action.targetOid}`);
            // Try to use action.filePath if available
            if (!action.filePath) {
                console.error('[CodeManager] No filePath in action either');
                return false;
            }
        }

        const filePath = mapping?.filePath || action.filePath;
        const currentCode = this.files.get(filePath);

        if (!currentCode) {
            console.warn(`[CodeManager] No code found for file: ${filePath}`);
            return false;
        }

        try {
            // Transform code
            // Note: transformCode expects its own Action type, we cast for compatibility
            const { transformCode } = await import('@/lib/parser');
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const newCode = transformCode(currentCode, action as any);

            // Check if transform was blocked
            if (newCode === null) {
                console.warn(`[CodeManager] Transform was blocked for action: ${action.description}`);
                return false;
            }

            // Update cache
            runInAction(() => {
                this.files.set(filePath, newCode);
            });

            // Queue debounced write
            this.queueFileWrite(filePath, newCode);

            console.log(`[CodeManager] Applied action: ${action.description}`);
            return true;
        } catch (error) {
            console.error('[CodeManager] Failed to apply action:', error);
            return false;
        }
    }

    /**
     * Revert an action (for undo)
     * Swaps before/after and applies
     */
    async revertAction(action: Action): Promise<boolean> {
        // Create inverted action
        const invertedAction: Action = {
            ...action,
            before: action.after,
            after: action.before,
            description: `Undo: ${action.description}`,
        };

        return this.applyAction(invertedAction);
    }

    // ============================================================================
    // File Writing (Debounced)
    // ============================================================================

    /**
     * Queue a debounced file write
     * Multiple rapid writes to same file will be coalesced
     */
    private queueFileWrite(filePath: string, content: string) {
        // Clear existing timeout for this file
        const existing = this.pendingWrites.get(filePath);
        if (existing) {
            clearTimeout(existing);
        }

        // Schedule write
        const timeout = setTimeout(async () => {
            this.pendingWrites.delete(filePath);
            await this.writeFile(filePath, content);
        }, this.writeDebounceMs);

        this.pendingWrites.set(filePath, timeout);
    }

    /**
     * Write file to disk
     * Note: Full implementation will use WebSocket/SandboxManager
     */
    private async writeFile(filePath: string, content: string): Promise<void> {
        // For now, just log
        // Full implementation in Week 5-6 will write via WebSocket
        console.log(`[CodeManager] Would write file: ${filePath} (${content.length} bytes)`);

        // Store selection for HMR restoration
        const elementsManager = this.rootStore.elementsManager;
        if (elementsManager.selectedOids.length > 0) {
            localStorage.setItem(
                'deverse-pending-selection',
                JSON.stringify(elementsManager.selectedOids)
            );
        }
    }

    // ============================================================================
    // OID Mapping
    // ============================================================================

    /**
     * Get mapping for an OID
     */
    getMapping(oid: string): OidMapping | undefined {
        return this.oidMap.get(oid);
    }

    /**
     * Update file path in action if missing
     */
    enrichAction(action: Action): Action {
        if (!action.filePath) {
            const mapping = this.oidMap.get(action.targetOid);
            if (mapping) {
                return { ...action, filePath: mapping.filePath };
            }
        }
        return action;
    }
}
