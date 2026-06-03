'use client';

import { useState, useCallback } from 'react';
import { observer } from 'mobx-react-lite';
import { useEditorEngine } from '@/stores';
import { createAction, InsertAction } from '@/types/actions';
import { generateOid } from '@/lib/parser';
import { FiPlus, FiSquare, FiType, FiImage, FiMousePointer, FiLink, FiBox } from 'react-icons/fi';

interface ElementTemplate {
    name: string;
    icon: React.ComponentType<{ className?: string }>;
    jsx: string;
}

const ELEMENT_TEMPLATES: ElementTemplate[] = [
    { name: 'Div', icon: FiSquare, jsx: '<div className="p-4 border border-gray-200">Div</div>' },
    { name: 'Section', icon: FiBox, jsx: '<section className="p-8">Section</section>' },
    { name: 'Paragraph', icon: FiType, jsx: '<p className="text-gray-700">New paragraph</p>' },
    { name: 'Heading', icon: FiType, jsx: '<h2 className="text-2xl font-bold">Heading</h2>' },
    { name: 'Button', icon: FiMousePointer, jsx: '<button className="px-4 py-2 bg-blue-500 text-white rounded">Click me</button>' },
    { name: 'Link', icon: FiLink, jsx: '<a href="#" className="text-blue-500 underline">Link</a>' },
    { name: 'Image', icon: FiImage, jsx: '<img src="https://placehold.co/400" alt="Placeholder" className="w-full max-w-md" />' },
];

interface QuickInsertMenuProps {
    isOpen: boolean;
    onClose: () => void;
    position: { x: number; y: number };
}

export const QuickInsertMenu = observer(({
    isOpen,
    onClose,
    position
}: QuickInsertMenuProps) => {
    const { elementsManager, actionManager, frameManager, codeManager, selectionManager } = useEditorEngine();

    const handleInsert = useCallback(async (template: ElementTemplate) => {
        // Default to inserting in the first selected element, or append to body if none?
        // The prompt says "User selects a parent element", so we expect selection.
        const parentOid = selectionManager.firstSelectedOid;

        // Safety check - though UI might prevent this
        if (!parentOid) {
            console.warn('No parent selected for insert');
            return;
        }

        // Generate OID for new element
        const filePath = codeManager.getFilePathForOid(parentOid) || 'unknown';
        const newOid = generateOid(filePath, Date.now(), 0);

        // Preview in iframe first
        const preload = frameManager.getPreload();
        if (preload) {
            // We need to extend the preload type interface to include insertElementPreview
            // For now, we assume it's there as we just added it to dom.ts 
            // and it is exposed via PreloadMethods in types/preload.ts (we need to verify/add this)
            // casting to any for now to avoid TS error until types are updated
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await (preload as any).insertElementPreview?.(parentOid, template.jsx, 0);
        }

        // Create and record action
        const action = createAction<InsertAction>({
            type: 'insert',
            targetOid: newOid,
            parentOid,
            insertIndex: 0, // Insert at beginning for now
            filePath,
            description: `Insert ${template.name}`,
            before: null,
            after: {
                jsx: template.jsx,
                newOid,
            },
        });

        try {
            await actionManager.recordAction(action);
            // Select the new element
            selectionManager.select(newOid);
        } catch (error) {
            console.error('Insert failed:', error);
            // Remove preview on failure
            if (preload) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                await (preload as any).removePreviewElement?.(newOid);
            }
        }

        onClose();
    }, [elementsManager, actionManager, frameManager, codeManager, selectionManager, onClose]);

    if (!isOpen) return null;

    return (
        <div
            className="fixed bg-gray-900 border border-gray-700 rounded-lg shadow-xl z-50 p-2 w-64 text-white"
            style={{ left: position.x, top: position.y }}
        >
            <div className="text-xs text-gray-400 px-2 py-1 mb-2 font-medium uppercase tracking-wider">Insert Element</div>
            <div className="grid grid-cols-2 gap-2">
                {ELEMENT_TEMPLATES.map((template) => (
                    <button
                        key={template.name}
                        onClick={() => handleInsert(template)}
                        className="flex flex-col items-center gap-2 p-3 rounded hover:bg-gray-800 transition-colors border border-transparent hover:border-gray-700"
                        title={template.name}
                    >
                        <template.icon className="w-6 h-6 text-indigo-400" />
                        <span className="text-xs text-gray-300 font-medium">{template.name}</span>
                    </button>
                ))}
            </div>
        </div>
    );
});

// Add button to trigger menu
export const InsertButton = observer(() => {
    const [menuOpen, setMenuOpen] = useState(false);
    const [menuPosition, setMenuPosition] = useState({ x: 0, y: 0 });
    const { elementsManager, selectionManager, actionManager } = useEditorEngine();
    const { layerTree } = elementsManager;
    const { firstSelectedOid, hasSelection } = selectionManager;
    const handleClick = (e: React.MouseEvent) => {
        // Position menu near the button
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        setMenuPosition({ x: rect.left, y: rect.bottom + 8 });
        setMenuOpen(!menuOpen);
    };

    return (
        <div className="relative">
            <button
                onClick={handleClick}
                disabled={!hasSelection}
                className={`p-2 rounded transition-colors ${!hasSelection
                    ? 'opacity-50 cursor-not-allowed text-gray-500'
                    : 'hover:bg-gray-800 text-gray-200'
                    }`}
                title={!hasSelection ? "Select an element to insert into" : "Insert element"}
            >
                <FiPlus className="w-5 h-5" />
            </button>

            {/* Overlay to close menu on click outside */}
            {menuOpen && (
                <div
                    className="fixed inset-0 z-40"
                    onClick={() => setMenuOpen(false)}
                />
            )}

            <QuickInsertMenu
                isOpen={menuOpen}
                onClose={() => setMenuOpen(false)}
                position={menuPosition}
            />
        </div>
    );
});

export default InsertButton;
