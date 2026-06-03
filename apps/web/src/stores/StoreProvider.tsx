'use client';

import { createContext, useContext, ReactNode, useMemo } from 'react';
import { RootStore, getRootStore } from './RootStore';

const StoreContext = createContext<RootStore | null>(null);

interface StoreProviderProps {
    children: ReactNode;
}

export function StoreProvider({ children }: StoreProviderProps) {
    // Use singleton to prevent duplicate makePersistable warnings
    const store = useMemo(() => getRootStore(), []);

    return (
        <StoreContext.Provider value={store}>
            {children}
        </StoreContext.Provider>
    );
}

export function useStores(): RootStore {
    const store = useContext(StoreContext);
    if (!store) {
        throw new Error('useStores must be used within a StoreProvider');
    }
    return store;
}

// Individual store hooks for convenience
export function useEditorStore() {
    return useStores().editorStore;
}

export function useCanvasStore() {
    return useStores().canvasStore;
}

export function useFileStore() {
    return useStores().fileStore;
}

export function useChatStore() {
    return useStores().chatStore;
}

export function useProjectStore() {
    return useStores().projectStore;
}

export function useElementsManager() {
    return useStores().elementsManager;
}

export function useHistoryManager() {
    return useStores().historyManager;
}

export function useCodeManager() {
    return useStores().codeManager;
}

export function useActionManager() {
    return useStores().actionManager;
}

export function useVersionControlStore() {
    return useStores().versionControlStore;
}

/**
 * Alias for useStores() - provides access to all stores
 * Named to match the EditorEngine pattern in execution_table.md
 */
export function useEditorEngine() {
    return useStores();
}

