'use client';

import { observer } from 'mobx-react-lite';
import { DocumentIcon, PlusIcon } from '@heroicons/react/24/outline';

// Placeholder pages
const placeholderPages = [
    { id: '1', name: 'Home', path: '/' },
    { id: '2', name: 'About', path: '/about' },
    { id: '3', name: 'Contact', path: '/contact' },
];

const PagesPanel = observer(() => {
    return (
        <div className="p-3">
            <div className="flex items-center justify-between mb-3 px-2">
                <h3 className="text-white text-[13px] font-medium">Pages</h3>
                <button className="p-1 text-[#666] hover:text-white hover:bg-[#2a2a2a] rounded transition-colors">
                    <PlusIcon className="w-4 h-4" />
                </button>
            </div>
            <div className="space-y-1">
                {placeholderPages.map((page) => (
                    <div
                        key={page.id}
                        className="flex items-center gap-2 py-2 px-2 hover:bg-[#2a2a2a] cursor-pointer rounded transition-colors"
                    >
                        <DocumentIcon className="w-4 h-4 text-[#666]" />
                        <div className="flex-1 min-w-0">
                            <p className="text-white text-[12px] truncate">{page.name}</p>
                            <p className="text-[#555] text-[10px] truncate">{page.path}</p>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
});

export default PagesPanel;
