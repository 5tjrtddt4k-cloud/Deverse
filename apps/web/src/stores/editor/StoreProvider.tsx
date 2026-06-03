'use client';

import React, { createContext, useContext, useEffect, useRef } from 'react';
import { EditorEngine, getEditorEngine } from './EditorEngine';

// Create context — singleton is created lazily inside EditorProvider, NOT at module scope
const EditorEngineContext = createContext<EditorEngine | null>(null);

interface EditorProviderProps {
    children: React.ReactNode;
    projectId?: string;
}

/**
 * Provider component - wrap editor pages with this
 */
export function EditorProvider({ children, projectId }: EditorProviderProps) {
    // Lazy-init singleton inside component (not at module scope) to avoid
    // creating it during SSR/bundle load before React hydration
    const engineRef = useRef<EditorEngine | null>(null);
    if (!engineRef.current) {
        engineRef.current = getEditorEngine();
    }
    const editorEngine = engineRef.current;

    // Track if component is still mounted (handles Strict Mode double-mount)
    const isMountedRef = useRef(false);
    const disposeTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    // Initialize on mount if projectId provided
    useEffect(() => {
        // Cancel any pending dispose from previous unmount
        if (disposeTimeoutRef.current) {
            clearTimeout(disposeTimeoutRef.current);
            disposeTimeoutRef.current = null;
        }

        isMountedRef.current = true;

        if (projectId) {
            editorEngine.initProject(projectId);
        }

        return () => {
            isMountedRef.current = false;

            // Delay dispose to handle React Strict Mode remount
            // If component remounts quickly, the timeout is cancelled above
            disposeTimeoutRef.current = setTimeout(() => {
                if (!isMountedRef.current) {
                    console.log('[EditorProvider] Disposing editor engine');
                    editorEngine.dispose();
                }
            }, 100);
        };
    }, [projectId, editorEngine]);

    return (
        <EditorEngineContext.Provider value={editorEngine}>
            {children}
        </EditorEngineContext.Provider>
    );
}

/**
 * Hook to access the editor engine
 */
export function useEditorEngine(): EditorEngine {
    const engine = useContext(EditorEngineContext);

    if (!engine) {
        throw new Error('useEditorEngine must be used within EditorProvider');
    }

    return engine;
}

/**
 * Get engine outside of React (for debugging)
 */
export function getEditorEngineInstance(): EditorEngine {
    return getEditorEngine();
}

/**
 * Convenience hook to access ErrorManager directly
 */
export function useErrorManager() {
    const engine = useEditorEngine();
    return engine.errorManager;
}
