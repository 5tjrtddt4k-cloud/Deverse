'use client';

import { observer } from 'mobx-react-lite';
import { useEditorStore } from '@/stores';
import { useResizablePanel } from '@/hooks/useResizablePanel';
import LayersPanel from './LeftPanel/LayersPanel';
import PagesPanel from './LeftPanel/PagesPanel';
import AssetsPanel from './LeftPanel/AssetsPanel';
import BrandingPanel from './LeftPanel/BrandingPanel';
import FileExplorer from './LeftPanel/FileExplorer';
import ResponsivePanel from './LeftPanel/ResponsivePanel';
import VersionControlPanel from './LeftPanel/VersionControlPanel';

const LeftPanel = observer(() => {
    const editorStore = useEditorStore();

    const { isResizing, handleProps } = useResizablePanel({
        width: editorStore.leftPanelWidth,
        minWidth: 180,
        maxWidth: 500,
        side: 'left',
        onResize: (w) => editorStore.setLeftPanelWidth(w),
    });

    const isOpen = editorStore.sidebarSelection !== null;

    const renderPanel = () => {
        switch (editorStore.sidebarSelection) {
            case 'layers':
                return <LayersPanel />;
            case 'pages':
                return <PagesPanel />;
            case 'assets':
                return <AssetsPanel />;
            case 'code':
                return <FileExplorer />;
            case 'branding':
                return <BrandingPanel />;
            case 'responsive':
                return <ResponsivePanel />;
            case 'version-control':
                return <VersionControlPanel />;
            default:
                return null;
        }
    };

    return (
        <aside
            className={`absolute top-0 left-0 bottom-0 z-[50] bg-[#1a1a1a] border-r border-[#2a2a2a] overflow-y-auto flex flex-col shadow-2xl shadow-black/50 transition-transform duration-200 ease-out ${
                isOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
            style={{ width: editorStore.leftPanelWidth }}
        >
            {renderPanel()}
            {/* Resize handle on right edge */}
            <div
                {...handleProps}
                className={`absolute top-0 right-0 w-1 h-full z-10 transition-colors ${
                    isResizing ? 'bg-blue-500/50' : 'hover:bg-blue-500/30'
                }`}
                style={{ cursor: 'col-resize' }}
            />
        </aside>
    );
});

export default LeftPanel;
