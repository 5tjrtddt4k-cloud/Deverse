import { makeAutoObservable, runInAction } from 'mobx';
import { makePersistable } from 'mobx-persist-store';

// Forward declare manager types to avoid circular imports timing issues
// The actual imports happen after class definitions are processed
import { ActionManager } from './ActionManager';
import { HistoryManager } from './HistoryManager';
import { CodeManager } from './CodeManager';
import { ElementsManager } from './ElementsManager';
import { SelectionManager } from './SelectionManager';
import { DragManager } from './DragManager';
import { FrameManager } from './FrameManager';
import { SandboxManager } from './SandboxManager';
import { ErrorManager } from './ErrorManager';

/**
 * EditorEngine - Central orchestrator for the DEVERSE Visual Editor
 *
 * This is the root MobX store that:
 * 1. Holds references to all sub-managers (ActionManager, HistoryManager, etc.)
 * 2. Provides a single initialization point for the editor
 * 3. Manages loading states and errors
 * 4. Enables cross-manager communication via the engine reference
 *
 * All sub-managers receive the engine in their constructor so they can call each other:
 * - actionManager calls historyManager.push() and codeManager.applyAction()
 * - historyManager calls codeManager.applyAction() for undo/redo
 * - codeManager calls sandboxManager.writeFile() to save
 *
 * @see visual_editor_architecture.md Section 3.5
 */
export class EditorEngine {
    // ============================================================================
    // Project State
    // ============================================================================

    /** Current project ID */
    projectId: string | null = null;

    /** Abort controller for in-progress initProject() — prevents race on rapid project switches */
    private initAbortController: AbortController | null = null;

    // ============================================================================
    // Loading State
    // ============================================================================

    /** True when editor is loading/initializing */
    isLoading: boolean = false;

    /** True when editor has been successfully initialized for a project */
    isInitialized: boolean = false;

    // ============================================================================
    // Error State
    // ============================================================================

    /** Current error message, or null if no error */
    error: string | null = null;

    // ============================================================================
    // Sub-Managers
    // ============================================================================

    /** Manages action recording and dispatching */
    actionManager!: ActionManager;

    /** Manages undo/redo stacks */
    historyManager!: HistoryManager;

    /** Manages source code files and AST transformations */
    codeManager!: CodeManager;

    /** Manages element selection, hover, and layer tree */
    elementsManager!: ElementsManager;

    /** Manages element selection and hover state */
    selectionManager!: SelectionManager;

    /** Manages drag and drop state */
    dragManager!: DragManager;

    /** Manages iframe connections and preload communication */
    frameManager!: FrameManager;

    /** Manages WebSocket connection to Django for file operations */
    sandboxManager!: SandboxManager;

    /** Centralized error handling and toast notifications */
    errorManager!: ErrorManager;

    constructor() {
        // Note: Managers are initialized lazily after construction
        // to avoid circular import issues. Call initializeManagers() after construction.
        // For now, we use definite assignment assertion (!) above.

        // Initialize all managers with reference to this engine
        // This allows cross-manager communication
        this.initializeManagers();

        // Make this class observable with MobX
        makeAutoObservable(this, {
            // Exclude managers from being made observable themselves
            // (they handle their own observability)
            actionManager: false,
            historyManager: false,
            codeManager: false,
            elementsManager: false,
            frameManager: false,
            sandboxManager: false,
            errorManager: false,
        });

        // Persist project ID
        if (typeof window !== 'undefined') {
            makePersistable(this, {
                name: 'EditorEngine',
                properties: ['projectId'],
                storage: window.localStorage,
            });
        }
    }

    /**
     * Initialize all sub-managers
     * Separated to handle potential circular import issues
     */
    private initializeManagers(): void {
        // Dynamic imports to avoid circular dependency issues at module load time
        // Each manager receives 'this' engine reference for cross-communication

        // For now, we'll use placeholder classes until the actual managers are created
        // These will be replaced in subsequent tasks (3.2-3.7)

        // Initialize managers directly
        // Circular dependencies are handled by managers importing EditorEngine as a type only
        this.actionManager = new ActionManager(this);
        this.historyManager = new HistoryManager(this);
        this.codeManager = new CodeManager(this);
        this.elementsManager = new ElementsManager(this);
        this.selectionManager = new SelectionManager(this);
        this.dragManager = new DragManager(this);
        this.frameManager = new FrameManager(this);
        this.sandboxManager = new SandboxManager(this);
        this.errorManager = new ErrorManager(this);
    }

    // ============================================================================
    // Lifecycle Methods
    // ============================================================================

    /**
     * Initialize the editor for a specific project
     * Call this when loading the editor page or switching projects
     *
     * @param projectId - The project to initialize the editor for
     */
    async initProject(projectId: string): Promise<void> {
        // Skip if already initialized for this project
        if (this.projectId === projectId && this.isInitialized) {
            console.log('[EditorEngine] Already initialized for project:', projectId);
            return;
        }

        // Abort any in-progress init (e.g. user switched projects quickly)
        if (this.initAbortController) {
            this.initAbortController.abort();
        }
        const abortController = new AbortController();
        this.initAbortController = abortController;

        runInAction(() => {
            this.isLoading = true;
            this.error = null;
            this.projectId = projectId;
        });

        try {
            // Step 1: Connect to WebSocket for file operations
            if (this.sandboxManager) {
                console.log('[EditorEngine] Connecting to sandbox...');
                await this.sandboxManager.connect(projectId);
            }

            // Check if a newer initProject() call has superseded this one
            if (abortController.signal.aborted) return;

            // Step 2: Load project files and build OID mappings
            if (this.codeManager) {
                console.log('[EditorEngine] Loading project files...');
                await this.codeManager.loadFiles();
            }

            // Check again after another async step
            if (abortController.signal.aborted) return;

            // Step 3: Clear history for new project (fresh undo/redo stacks)
            if (this.historyManager) {
                this.historyManager.clear();
            }

            runInAction(() => {
                this.isInitialized = true;
                console.log('[EditorEngine] Initialized successfully for project:', projectId);
            });
        } catch (err) {
            // Don't report errors for aborted inits
            if (abortController.signal.aborted) return;

            runInAction(() => {
                this.error = err instanceof Error ? err.message : 'Failed to initialize editor';
                console.error('[EditorEngine] Initialization failed:', err);
                this.errorManager?.report(
                    err instanceof Error ? err : 'Failed to initialize editor',
                    'critical',
                    'EditorEngine'
                );
            });
            throw err; // Re-throw so caller can handle
        } finally {
            // Only clear loading if this is still the current init
            if (!abortController.signal.aborted) {
                runInAction(() => {
                    this.isLoading = false;
                });
            }
        }
    }

    /**
     * Cleanup when leaving the editor
     * Call this when unmounting the editor page or switching away from a project
     */
    async dispose(): Promise<void> {
        console.log('[EditorEngine] Disposing...');

        // Abort any in-progress init to prevent post-dispose side effects
        if (this.initAbortController) {
            this.initAbortController.abort();
            this.initAbortController = null;
        }

        // Flush pending file writes before disconnecting WebSocket
        if (this.codeManager) {
            try {
                await this.codeManager.flushPendingWrites();
            } catch (e) {
                console.warn('[EditorEngine] Failed to flush pending writes:', e);
            }
        }

        // Disconnect from WebSocket
        if (this.sandboxManager) {
            this.sandboxManager.disconnect();
        }

        // Disconnect all iframe connections
        if (this.frameManager) {
            this.frameManager.disconnectAll();
        }

        // Clear history
        if (this.historyManager) {
            this.historyManager.clear();
        }

        // Clear element selection
        if (this.selectionManager) {
            this.selectionManager.clearSelection();
        }

        // Clear error timers
        if (this.errorManager) {
            this.errorManager.clear();
        }

        // Clear code manager cache
        if (this.codeManager) {
            this.codeManager.clear();
        }

        runInAction(() => {
            this.projectId = null;
            this.isInitialized = false;
            this.error = null;
        });

        console.log('[EditorEngine] Disposed successfully');
    }

    /**
     * Reset error state
     * Use when user acknowledges an error or retries an operation
     */
    clearError(): void {
        runInAction(() => {
            this.error = null;
        });
    }

    // ============================================================================
    // Computed Properties
    // ============================================================================

    /**
     * Check if the editor is ready for use
     */
    get isReady(): boolean {
        return this.isInitialized && !this.isLoading && !this.error;
    }

    /**
     * Check if there's an active error
     */
    get hasError(): boolean {
        return this.error !== null;
    }
}

// ============================================================================
// Singleton Management
// ============================================================================

/** Singleton instance (created lazily) */
let editorEngineInstance: EditorEngine | null = null;

/**
 * Get the singleton EditorEngine instance
 * Creates the instance on first call
 *
 * Use this in StoreProvider or anywhere you need the global EditorEngine
 */
export function getEditorEngine(): EditorEngine {
    if (!editorEngineInstance) {
        editorEngineInstance = new EditorEngine();
    }
    return editorEngineInstance;
}

/**
 * Reset the singleton instance (useful for testing)
 */
export function resetEditorEngine(): void {
    if (editorEngineInstance) {
        editorEngineInstance.dispose();
    }
    editorEngineInstance = null;
}
