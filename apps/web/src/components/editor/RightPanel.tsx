'use client';

import { observer } from 'mobx-react-lite';
import { useEditorStore, useProjectStore } from '@/stores';
import { useResizablePanel } from '@/hooks/useResizablePanel';
import { useAgentSSE } from '@/hooks/useAgentSSE';
import ChatPanel from './RightPanel/ChatPanel';
import PropertiesPanel from './RightPanel/PropertiesPanel';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';

const RightPanel = observer(() => {
    const editorStore = useEditorStore();
    const projectStore = useProjectStore();

    // SSE connection lives here (not in ChatPanel) so it survives Chat/Edit tab switches.
    // Without this, switching to Edit tab kills the SSE connection and events are missed.
    useAgentSSE(projectStore.project?.id || '');

    const { isResizing, handleProps } = useResizablePanel({
        width: editorStore.rightPanelWidth,
        minWidth: 280,
        maxWidth: 600,
        side: 'right',
        onResize: (w) => editorStore.setRightPanelWidth(w),
    });

    const isOpen = editorStore.rightPanelMode !== null;

    return (
        <aside
            className={`absolute top-0 right-0 bottom-0 z-[50] bg-[#131313] border-l border-[#2a2a2a] flex flex-col shadow-2xl shadow-black/50 transition-transform duration-200 ease-out ${
                isOpen ? 'translate-x-0' : 'translate-x-full'
            }`}
            style={{ width: editorStore.rightPanelWidth }}
        >
            {/* Resize handle on left edge */}
            <div
                {...handleProps}
                className={`absolute top-0 left-0 w-1 h-full z-10 transition-colors ${
                    isResizing ? 'bg-blue-500/50' : 'hover:bg-blue-500/30'
                }`}
                style={{ cursor: 'col-resize' }}
            />
            <ErrorBoundary>
                {editorStore.rightPanelMode === 'chat' ? (
                    <ChatPanel />
                ) : editorStore.rightPanelMode === 'edit' ? (
                    <PropertiesPanel />
                ) : null}
            </ErrorBoundary>
        </aside>
    );
});

export default RightPanel;
