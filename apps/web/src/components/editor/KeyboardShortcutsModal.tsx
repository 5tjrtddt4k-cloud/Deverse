'use client';

interface KeyboardShortcutsModalProps {
    isOpen: boolean;
    onClose: () => void;
}

const shortcuts = [
    { keys: ['Ctrl', 'Z'], action: 'Undo' },
    { keys: ['Ctrl', 'Shift', 'Z'], action: 'Redo' },
    { keys: ['Ctrl', 'C'], action: 'Copy element' },
    { keys: ['Ctrl', 'V'], action: 'Paste element' },
    { keys: ['Ctrl', 'D'], action: 'Duplicate element' },
    { keys: ['Delete'], action: 'Delete selected' },
    { keys: ['Escape'], action: 'Clear selection' },
    { keys: ['↑', '↓', '←', '→'], action: 'Nudge 1px' },
    { keys: ['Shift', '↑↓←→'], action: 'Nudge 10px' },
    { keys: ['?'], action: 'Show this help' },
];

export function KeyboardShortcutsModal({ isOpen, onClose }: KeyboardShortcutsModalProps) {
    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 backdrop-blur-sm"
            onClick={onClose}
        >
            <div
                className="bg-[#1a1a1a] border border-[#333] rounded-xl p-6 max-w-md w-full mx-4 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between mb-5">
                    <h2 className="text-lg font-semibold text-white">
                        Keyboard Shortcuts
                    </h2>
                    <button
                        onClick={onClose}
                        className="text-gray-400 hover:text-white transition-colors"
                        aria-label="Close"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <div className="space-y-2">
                    {shortcuts.map((shortcut, index) => (
                        <div
                            key={index}
                            className="flex justify-between items-center py-2 px-2 rounded-lg hover:bg-[#252525] transition-colors"
                        >
                            <span className="text-gray-300 text-sm">{shortcut.action}</span>
                            <div className="flex gap-1">
                                {shortcut.keys.map((key, keyIndex) => (
                                    <kbd
                                        key={keyIndex}
                                        className="px-2 py-1 bg-[#333] border border-[#444] rounded text-xs text-gray-200 font-mono min-w-[24px] text-center"
                                    >
                                        {key}
                                    </kbd>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>

                <p className="text-xs text-gray-500 mt-4 text-center">
                    On Mac, use ⌘ instead of Ctrl
                </p>

                <button
                    onClick={onClose}
                    className="mt-5 w-full py-2.5 bg-blue-600 hover:bg-blue-700 rounded-lg text-white text-sm font-medium transition-colors"
                >
                    Got it
                </button>
            </div>
        </div>
    );
}
