'use client';

import { observer } from 'mobx-react-lite';
import { useState, useEffect } from 'react';
import { useCanvasStore } from '@/stores';
import { PRESET_SIZES } from '@/stores/CanvasStore';
import { PlusIcon, TrashIcon } from '@heroicons/react/24/outline';

const ResponsivePanel = observer(() => {
    const canvasStore = useCanvasStore();
    const [showAddForm, setShowAddForm] = useState(false);
    const [newName, setNewName] = useState('');
    const [newWidth, setNewWidth] = useState('');
    const [newHeight, setNewHeight] = useState('');

    // Local state for editable inputs
    const [editWidth, setEditWidth] = useState('');
    const [editHeight, setEditHeight] = useState('');

    const selectedFrame = canvasStore.selectedFrame;

    // Sync local state when selected frame changes
    useEffect(() => {
        if (selectedFrame) {
            setEditWidth(String(selectedFrame.width));
            setEditHeight(String(selectedFrame.height));
        }
    }, [selectedFrame?.id, selectedFrame?.width, selectedFrame?.height]);

    // Handle adding a new frame to canvas
    const handleAddFrame = (name: string, width: number, height: number) => {
        canvasStore.addFrame(name, width, height);
    };

    const handleAddCustomFrame = () => {
        if (newName && newWidth && newHeight) {
            const w = parseInt(newWidth) || 1280;
            const h = parseInt(newHeight) || 800;
            canvasStore.addFrame(newName, w, h);
            setNewName('');
            setNewWidth('');
            setNewHeight('');
            setShowAddForm(false);
        }
    };

    // Apply width when user finishes editing
    const applyWidth = () => {
        const num = parseInt(editWidth);
        if (selectedFrame && num && num >= 320) {
            canvasStore.setFrameWidth(selectedFrame.id, num);
        } else if (selectedFrame) {
            setEditWidth(String(selectedFrame.width));
        }
    };

    // Apply height when user finishes editing
    const applyHeight = () => {
        const num = parseInt(editHeight);
        if (selectedFrame && num && num >= 320) {
            canvasStore.setFrameHeight(selectedFrame.id, num);
        } else if (selectedFrame) {
            setEditHeight(String(selectedFrame.height));
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent, field: 'width' | 'height') => {
        if (e.key === 'Enter') {
            field === 'width' ? applyWidth() : applyHeight();
            (e.target as HTMLInputElement).blur();
        }
    };

    return (
        <div className="p-3">
            <h3 className="text-white text-[13px] font-medium mb-4 px-2">Responsive</h3>

            {/* Current Size Display */}
            {selectedFrame && (
                <div className="mb-4 px-2">
                    <div className="bg-[#2a2a2a] rounded-lg p-3">
                        <div className="flex items-center justify-between mb-2">
                            <p className="text-[#666] text-[10px] uppercase tracking-wider">Selected Frame</p>
                            <p className="text-white text-[11px]">{selectedFrame.name}</p>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="flex-1">
                                <label className="text-[#666] text-[10px] mb-1 block">Width</label>
                                <input
                                    type="text"
                                    value={editWidth}
                                    onChange={(e) => setEditWidth(e.target.value)}
                                    onBlur={applyWidth}
                                    onKeyDown={(e) => handleKeyDown(e, 'width')}
                                    className="w-full px-2 py-1.5 bg-[#1a1a1a] border border-[#333] rounded text-white text-[12px] outline-none focus:border-blue-500/50"
                                />
                            </div>
                            <span className="text-[#666] text-[12px] mt-4">×</span>
                            <div className="flex-1">
                                <label className="text-[#666] text-[10px] mb-1 block">Height</label>
                                <input
                                    type="text"
                                    value={editHeight}
                                    onChange={(e) => setEditHeight(e.target.value)}
                                    onBlur={applyHeight}
                                    onKeyDown={(e) => handleKeyDown(e, 'height')}
                                    className="w-full px-2 py-1.5 bg-[#1a1a1a] border border-[#333] rounded text-white text-[12px] outline-none focus:border-blue-500/50"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            )}


            {/* Frames on Canvas */}
            <div className="mb-4">
                <div className="flex items-center justify-between mb-2 px-2">
                    <p className="text-[#666] text-[10px] uppercase tracking-wider">Frames ({canvasStore.frames.length})</p>
                </div>
                <div className="space-y-1 max-h-32 overflow-y-auto">
                    {canvasStore.frames.map((frame) => (
                        <div
                            key={frame.id}
                            onClick={() => canvasStore.selectFrame(frame.id)}
                            className={`flex items-center gap-2 px-2 py-2 rounded-lg cursor-pointer transition-colors ${canvasStore.selectedFrameId === frame.id
                                ? 'bg-blue-600/20 text-white'
                                : 'text-[#888] hover:bg-[#2a2a2a] hover:text-white'
                                }`}
                        >
                            <div className="flex-1 min-w-0">
                                <p className="text-[12px] truncate">{frame.name}</p>
                                <p className="text-[10px] text-[#666]">{frame.width} × {frame.height}</p>
                            </div>
                            {canvasStore.frames.length > 1 && (
                                <button
                                    onClick={(e) => { e.stopPropagation(); canvasStore.removeFrame(frame.id); }}
                                    className="p-1 text-[#666] hover:text-red-500"
                                >
                                    <TrashIcon className="w-3 h-3" />
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            </div>

            {/* Add Frame from Presets */}
            <div className="mb-4">
                <p className="text-[#666] text-[10px] uppercase tracking-wider mb-2 px-2">Add Frame</p>
                <div className="space-y-1">
                    {PRESET_SIZES.map((preset) => (
                        <button
                            key={preset.name}
                            onClick={() => handleAddFrame(preset.name, preset.width, preset.height)}
                            className="w-full flex items-center gap-3 px-2 py-2 rounded-lg text-left text-[#888] hover:bg-[#2a2a2a] hover:text-white transition-colors"
                        >
                            <span className="text-[14px]">{preset.icon}</span>
                            <div className="flex-1 min-w-0">
                                <p className="text-[12px] truncate">{preset.name}</p>
                                <p className="text-[10px] text-[#666]">{preset.width} × {preset.height}</p>
                            </div>
                            <PlusIcon className="w-4 h-4 text-[#666]" />
                        </button>
                    ))}
                </div>
            </div>

            {/* Custom Frame */}
            <div>
                <div className="flex items-center justify-between mb-2 px-2">
                    <p className="text-[#666] text-[10px] uppercase tracking-wider">Custom</p>
                    <button
                        onClick={() => setShowAddForm(!showAddForm)}
                        className="p-1 text-[#666] hover:text-white hover:bg-[#2a2a2a] rounded transition-colors"
                    >
                        <PlusIcon className="w-4 h-4" />
                    </button>
                </div>

                {showAddForm && (
                    <div className="mb-3 px-2">
                        <div className="bg-[#2a2a2a] rounded-lg p-3 space-y-2">
                            <input
                                type="text"
                                placeholder="Frame name"
                                value={newName}
                                onChange={(e) => setNewName(e.target.value)}
                                className="w-full px-2 py-1.5 bg-[#1a1a1a] border border-[#333] rounded text-white text-[12px] placeholder:text-[#555] outline-none focus:border-blue-500/50"
                            />
                            <div className="flex items-center gap-2">
                                <input
                                    type="text"
                                    placeholder="Width"
                                    value={newWidth}
                                    onChange={(e) => setNewWidth(e.target.value)}
                                    className="flex-1 px-2 py-1.5 bg-[#1a1a1a] border border-[#333] rounded text-white text-[12px] placeholder:text-[#555] outline-none focus:border-blue-500/50"
                                />
                                <span className="text-[#666] text-[12px]">×</span>
                                <input
                                    type="text"
                                    placeholder="Height"
                                    value={newHeight}
                                    onChange={(e) => setNewHeight(e.target.value)}
                                    className="flex-1 px-2 py-1.5 bg-[#1a1a1a] border border-[#333] rounded text-white text-[12px] placeholder:text-[#555] outline-none focus:border-blue-500/50"
                                />
                            </div>
                            <button
                                onClick={handleAddCustomFrame}
                                className="w-full py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[12px] rounded transition-colors"
                            >
                                Add Frame
                            </button>
                        </div>
                    </div>
                )}

                {/* Saved Custom Sizes */}
                {canvasStore.customSizes.length > 0 && (
                    <div className="space-y-1 px-2">
                        {canvasStore.customSizes.map((size) => (
                            <div key={size.id} className="flex items-center gap-2">
                                <button
                                    onClick={() => handleAddFrame(size.name, size.width, size.height)}
                                    className="flex-1 flex items-center gap-2 py-2 text-left text-[#888] hover:text-white"
                                >
                                    <div className="min-w-0">
                                        <p className="text-[12px] truncate">{size.name}</p>
                                        <p className="text-[10px] text-[#666]">{size.width} × {size.height}</p>
                                    </div>
                                </button>
                                <button
                                    onClick={() => canvasStore.removeCustomSize(size.id)}
                                    className="p-1 text-[#666] hover:text-red-500"
                                >
                                    <TrashIcon className="w-3 h-3" />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
});

export default ResponsivePanel;
