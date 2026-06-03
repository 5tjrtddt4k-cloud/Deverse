'use client';

import { observer } from 'mobx-react-lite';
import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useCanvasStore, useEditorStore, useEditorEngine } from '@/stores';
import {
    CursorArrowRaysIcon,
    HandRaisedIcon,
    MagnifyingGlassPlusIcon,
    MagnifyingGlassMinusIcon,
    CommandLineIcon,
    Square2StackIcon,
    ArrowUturnLeftIcon,
    ArrowUturnRightIcon,
    PencilIcon,
    TrashIcon,
    PhotoIcon,
} from '@heroicons/react/24/outline';
import { Squares2X2Icon } from '@heroicons/react/24/solid';
import ColorPicker from './RightPanel/ColorPicker';
import type { CanvasTool } from '@/types/editor';

interface ToolButton {
    id: CanvasTool | 'zoomIn' | 'zoomOut' | 'terminal' | 'addImage';
    icon: typeof CursorArrowRaysIcon;
    label: string;
    isTool?: boolean;
}

const tools: ToolButton[] = [
    { id: 'pointer', icon: CursorArrowRaysIcon, label: 'Select (V)', isTool: true },
    { id: 'hand', icon: HandRaisedIcon, label: 'Pan (H)', isTool: true },
    { id: 'div', icon: Square2StackIcon, label: 'Insert Div', isTool: true },
];

const drawingTools: ToolButton[] = [
    { id: 'pencil', icon: PencilIcon, label: 'Sketch (S)', isTool: true },
    { id: 'rectangle', icon: Squares2X2Icon, label: 'Rectangle (R)', isTool: true },
    { id: 'eraser', icon: TrashIcon, label: 'Eraser (E)', isTool: true },
];

const actions: ToolButton[] = [
    { id: 'zoomIn', icon: MagnifyingGlassPlusIcon, label: 'Zoom In' },
    { id: 'zoomOut', icon: MagnifyingGlassMinusIcon, label: 'Zoom Out' },
    { id: 'terminal', icon: CommandLineIcon, label: 'Terminal' },
];

const Toolbar = observer(() => {
    const canvasStore = useCanvasStore();
    const editorStore = useEditorStore();
    const { historyManager } = useEditorEngine();

    const [pickerOpen, setPickerOpen] = useState(false);
    const [pickerPos, setPickerPos] = useState({ top: 0, left: 0 });
    const swatchRef = useRef<HTMLButtonElement>(null);
    const pickerRef = useRef<HTMLDivElement>(null);

    // Position the picker above the swatch button
    const openPicker = useCallback(() => {
        if (!swatchRef.current) return;
        const rect = swatchRef.current.getBoundingClientRect();
        const pickerWidth = 272;
        setPickerPos({
            top: rect.top - 8, // 8px gap above button
            left: rect.left + rect.width / 2 - pickerWidth / 2,
        });
        setPickerOpen(true);
    }, []);

    // Close picker when clicking outside
    useEffect(() => {
        if (!pickerOpen) return;
        const handlePointerDown = (e: PointerEvent) => {
            if (
                pickerRef.current?.contains(e.target as Node) ||
                swatchRef.current?.contains(e.target as Node)
            ) return;
            setPickerOpen(false);
        };
        window.addEventListener('pointerdown', handlePointerDown);
        return () => window.removeEventListener('pointerdown', handlePointerDown);
    }, [pickerOpen]);

    const imageInputRef = useRef<HTMLInputElement>(null);

    const handleClick = (id: string) => {
        if (id === 'zoomIn') {
            canvasStore.zoomIn();
        } else if (id === 'zoomOut') {
            canvasStore.zoomOut();
        } else if (id === 'terminal') {
            editorStore.toggleBottomPanel();
        } else if (id === 'undo') {
            historyManager.undo();
        } else if (id === 'redo') {
            historyManager.redo();
        } else if (id === 'addImage') {
            imageInputRef.current?.click();
        } else {
            canvasStore.setTool(id as CanvasTool);
        }
    };

    const handleImageFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || []);
        files.forEach(file => {
            if (file.type.startsWith('image/')) {
                canvasStore.addCanvasImage(file, { x: 0, y: 0 });
            }
        });
        e.target.value = '';
    }, [canvasStore]);

    // Keyboard shortcuts
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            // Don't capture if user is typing in an input/textarea
            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
            if (e.ctrlKey || e.metaKey || e.altKey) return;

            switch (e.key.toLowerCase()) {
                case 'v': canvasStore.setTool('pointer'); break;
                case 'h': canvasStore.setTool('hand'); break;
                case 's': canvasStore.setTool('pencil'); break;
                case 'r': canvasStore.setTool('rectangle'); break;
                case 'e': canvasStore.setTool('eraser'); break;
                case 'escape': canvasStore.setTool('pointer'); break;
            }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [canvasStore]);

    return (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-[40] flex items-center gap-1 px-2 py-1.5 bg-[#1a1a1a] rounded-xl border border-[#2a2a2a] shadow-xl">
            {/* Undo/Redo */}
            <div className="flex gap-1 mr-1">
                <button
                    onClick={() => historyManager.undo()}
                    disabled={!historyManager.canUndo}
                    className="p-2 rounded-lg text-[#666] hover:text-white hover:bg-[#2a2a2a] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    title={`Undo (${historyManager.undoDescription || 'Ctrl+Z'})`}
                >
                    <ArrowUturnLeftIcon className="w-4 h-4" />
                </button>
                <button
                    onClick={() => historyManager.redo()}
                    disabled={!historyManager.canRedo}
                    className="p-2 rounded-lg text-[#666] hover:text-white hover:bg-[#2a2a2a] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    title={`Redo (${historyManager.redoDescription || 'Ctrl+Y'})`}
                >
                    <ArrowUturnRightIcon className="w-4 h-4" />
                </button>
            </div>

            <div className="w-px h-5 bg-[#333] mx-1" />

            {/* Canvas Background Color Picker */}
            <button
                ref={swatchRef}
                onClick={() => pickerOpen ? setPickerOpen(false) : openPicker()}
                className={`p-2 rounded-lg transition-colors ${
                    pickerOpen
                        ? 'bg-[#2a2a2a] text-white'
                        : 'text-[#666] hover:text-white hover:bg-[#2a2a2a]'
                }`}
                title="Canvas Background"
            >
                <div
                    className="w-4 h-4 rounded border border-[#555]"
                    style={{ backgroundColor: canvasStore.backgroundColor }}
                />
            </button>

            {/* Color Picker Portal */}
            {pickerOpen && typeof document !== 'undefined' && createPortal(
                <div
                    ref={pickerRef}
                    className="fixed z-[9999] w-[272px] bg-[#161616] border border-[#282828] rounded-xl shadow-2xl shadow-black/70"
                    style={{
                        top: pickerPos.top,
                        left: pickerPos.left,
                        transform: 'translateY(-100%)',
                    }}
                    onMouseDown={e => e.stopPropagation()}
                    onPointerDown={e => e.stopPropagation()}
                    onClick={e => e.stopPropagation()}
                >
                    <ColorPicker
                        value={canvasStore.backgroundColor}
                        onChange={(color) => canvasStore.setBackgroundColor(color)}
                        onClose={() => setPickerOpen(false)}
                        solidOnly
                    />
                </div>,
                document.body
            )}

            {tools.map((tool) => {
                const Icon = tool.icon;
                const isActive = tool.isTool && canvasStore.tool === tool.id;

                return (
                    <button
                        key={tool.id}
                        onClick={() => handleClick(tool.id)}
                        className={`p-2 rounded-lg transition-colors ${isActive
                            ? 'bg-blue-600 text-white'
                            : 'text-[#666] hover:text-white hover:bg-[#2a2a2a]'
                            }`}
                        title={tool.label}
                    >
                        <Icon className="w-4 h-4" />
                    </button>
                );
            })}

            <div className="w-px h-5 bg-[#333] mx-1" />

            {/* Drawing tools */}
            {drawingTools.map((tool) => {
                const Icon = tool.icon;
                const isActive = tool.isTool && canvasStore.tool === tool.id;

                return (
                    <button
                        key={tool.id}
                        onClick={() => handleClick(tool.id)}
                        className={`p-2 rounded-lg transition-colors ${isActive
                            ? 'bg-purple-600 text-white'
                            : 'text-[#666] hover:text-white hover:bg-[#2a2a2a]'
                            }`}
                        title={tool.label}
                    >
                        <Icon className="w-4 h-4" />
                    </button>
                );
            })}

            <div className="w-px h-5 bg-[#333] mx-1" />

            {/* Add Image to Canvas */}
            <button
                onClick={() => handleClick('addImage')}
                className="p-2 rounded-lg text-[#666] hover:text-white hover:bg-[#2a2a2a] transition-colors"
                title="Add Image to Canvas"
            >
                <PhotoIcon className="w-4 h-4" />
            </button>

            <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleImageFileSelect}
            />

            <div className="w-px h-5 bg-[#333] mx-1" />

            {actions.map((action) => {
                const Icon = action.icon;
                const isActive = action.id === 'terminal' && editorStore.bottomPanelOpen;

                return (
                    <button
                        key={action.id}
                        onClick={() => handleClick(action.id)}
                        className={`p-2 rounded-lg transition-colors ${
                            isActive
                                ? 'bg-blue-600 text-white'
                                : 'text-[#666] hover:text-white hover:bg-[#2a2a2a]'
                        }`}
                        title={action.label}
                    >
                        <Icon className="w-4 h-4" />
                    </button>
                );
            })}

            {/* Zoom indicator */}
            <div className="px-2 text-[#666] text-[11px] min-w-[40px] text-center">
                {Math.round(canvasStore.zoom * 100)}%
            </div>
        </div>
    );
});

export default Toolbar;
