'use client';

import { observer } from 'mobx-react-lite';
import { useEditorStore } from '@/stores';
import {
    Square3Stack3DIcon,
    SwatchIcon,
    DevicePhoneMobileIcon,
    DocumentIcon,
    PhotoIcon,
    CodeBracketIcon,
    ClockIcon,
} from '@heroicons/react/24/outline';
import type { SidebarSelection } from '@/types/editor';

const sidebarItems: { id: SidebarSelection; icon: typeof Square3Stack3DIcon; label: string }[] = [
    { id: 'layers', icon: Square3Stack3DIcon, label: 'Layers' },
    { id: 'branding', icon: SwatchIcon, label: 'Branding' },
    { id: 'responsive', icon: DevicePhoneMobileIcon, label: 'Responsive' },
    { id: 'pages', icon: DocumentIcon, label: 'Pages' },
    { id: 'assets', icon: PhotoIcon, label: 'Assets' },
    { id: 'code', icon: CodeBracketIcon, label: 'Code' },
    { id: 'version-control', icon: ClockIcon, label: 'Version Control' },
];

const EditorSidebar = observer(() => {
    const editorStore = useEditorStore();

    return (
        <aside className="w-12 bg-[#131313] border-r border-[#2a2a2a] flex flex-col items-center py-3 gap-1">
            {sidebarItems.map((item) => {
                const Icon = item.icon;
                const isActive = editorStore.sidebarSelection === item.id;

                return (
                    <button
                        key={item.id}
                        onClick={() => editorStore.setSidebarSelection(item.id)}
                        className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${isActive
                                ? 'bg-blue-600 text-white'
                                : 'text-[#666] hover:text-white hover:bg-[#1a1a1a]'
                            }`}
                        title={item.label}
                    >
                        <Icon className="w-5 h-5" />
                    </button>
                );
            })}
        </aside>
    );
});

export default EditorSidebar;
