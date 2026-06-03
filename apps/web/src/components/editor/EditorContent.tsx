'use client';

import { useEffect } from 'react';
import { observer } from 'mobx-react-lite';
import { reaction } from 'mobx';
import { StoreProvider, EditorProvider, useProjectStore, useCanvasStore, useEditorStore, useFileStore } from '@/stores';
import { useEditorEngine } from '@/stores/editor';
import { useEditorShortcuts } from '@/hooks/useEditorShortcuts';
import { KeyboardShortcutsModal } from '@/components/editor/KeyboardShortcutsModal';
import TopBar from '@/components/editor/TopBar';
import EditorSidebar from '@/components/editor/Sidebar';
import LeftPanel from '@/components/editor/LeftPanel';
import Canvas from '@/components/editor/Canvas';
import MonacoEditor from '@/components/editor/MonacoEditor';
import RightPanel from '@/components/editor/RightPanel';
import BottomPanel from '@/components/editor/BottomPanel';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import ProjectSleepOverlay from '@/components/editor/ProjectSleepOverlay';

const EditorInner = observer(() => {
    const projectStore = useProjectStore();
    const canvasStore = useCanvasStore();
    const editorStore = useEditorStore();
    const fileStore = useFileStore();
    const editorEngine = useEditorEngine();

    // Enable keyboard shortcuts
    const { showHelp, setShowHelp } = useEditorShortcuts();

    // Fetch project and editor config on mount
    useEffect(() => {
        const projectId = editorEngine.projectId;
        if (projectId) {
            projectStore.fetchProject(projectId);
            canvasStore.loadFromAPI(projectId);
            // Scope file tabs to this project (clears stale tabs from other projects)
            fileStore.setProjectContext(projectId);
        }
    }, [editorEngine.projectId, projectStore, canvasStore, fileStore]);

    // Auto-show properties panel when an element is selected
    useEffect(() => {
        const disposer = reaction(
            () => editorEngine.selectionManager.selectedOids.length,
            (count, prevCount) => {
                if (count > 0 && prevCount === 0) {
                    editorStore.openRightPanel('edit');
                }
            }
        );
        return disposer;
    }, [editorEngine, editorStore]);

    const isInteractMode = editorStore.mode === 'interact';

    return (
        <div className="h-screen flex flex-col bg-[#0a0a0a] overflow-hidden">
            <TopBar />
            <div className="flex-1 flex overflow-hidden">
                {!isInteractMode && (
                    <ErrorBoundary>
                        <EditorSidebar />
                    </ErrorBoundary>
                )}
                <div className="flex-1 flex flex-col overflow-hidden">
                    <div className="flex-1 relative overflow-hidden">
                        <ErrorBoundary>
                            <Canvas />
                        </ErrorBoundary>
                        <ProjectSleepOverlay />
                        {!isInteractMode && (
                            <>
                                <ErrorBoundary>
                                    <MonacoEditor />
                                </ErrorBoundary>
                                <ErrorBoundary>
                                    <LeftPanel />
                                </ErrorBoundary>
                                <ErrorBoundary>
                                    <RightPanel />
                                </ErrorBoundary>
                            </>
                        )}
                    </div>
                    {!isInteractMode && (
                        <ErrorBoundary>
                            <BottomPanel />
                        </ErrorBoundary>
                    )}
                </div>
            </div>

            <KeyboardShortcutsModal
                isOpen={showHelp}
                onClose={() => setShowHelp(false)}
            />
        </div>
    );
});

interface EditorContentProps {
    projectId: string;
}

export default function EditorContent({ projectId }: EditorContentProps) {
    return (
        <StoreProvider>
            <EditorProvider projectId={projectId}>
                <EditorInner />
            </EditorProvider>
        </StoreProvider>
    );
}
