'use client';

import { useState, useEffect } from 'react';
import { XMarkIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';

interface DeleteProjectModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => Promise<void>;
    projectName: string;
}

type Step = 'warning' | 'confirmation' | 'deleting';

const LOADING_MESSAGES = [
    'Stopping containers...',
    'Destroying database...',
    'Removing storage volumes...',
    'Cleaning up network routes...',
    'Finalizing deletion...'
];

export default function DeleteProjectModal({ isOpen, onClose, onConfirm, projectName }: DeleteProjectModalProps) {
    const [step, setStep] = useState<Step>('warning');
    const [confirmInput, setConfirmInput] = useState('');
    const [loadingMessageIndex, setLoadingMessageIndex] = useState(0);
    const [error, setError] = useState<string | null>(null);

    // Reset state when opening
    useEffect(() => {
        if (isOpen) {
            setStep('warning');
            setConfirmInput('');
            setLoadingMessageIndex(0);
            setError(null);
        }
    }, [isOpen]);

    // Cycle loading messages during deletion
    useEffect(() => {
        let interval: NodeJS.Timeout;
        if (step === 'deleting') {
            interval = setInterval(() => {
                setLoadingMessageIndex((prev) => (prev + 1) % LOADING_MESSAGES.length);
            }, 1500);
        }
        return () => clearInterval(interval);
    }, [step]);

    const handleInitialContinue = () => {
        setStep('confirmation');
    };

    const handleFinalDelete = async () => {
        if (confirmInput !== projectName) return;

        setStep('deleting');
        setError(null);

        try {
            await onConfirm();
            onClose();
        } catch (err: any) {
            setStep('confirmation'); // Go back to confirmation on error
            setError(err.message || 'Failed to delete project');
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
            <div className="bg-[#1a1a1a] border border-[#333] rounded-xl w-[480px] shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">

                {/* Header (hidden in 'deleting' mode for cleaner look, or kept?) */}
                {step !== 'deleting' && (
                    <div className="flex items-center justify-between p-4 border-b border-[#333]">
                        <h3 className="text-white font-medium text-[16px]">
                            {step === 'warning' ? `Delete ${projectName}?` : 'Final Confirmation'}
                        </h3>
                        <button
                            onClick={onClose}
                            className="text-[#666] hover:text-white transition-colors"
                        >
                            <XMarkIcon className="w-5 h-5" />
                        </button>
                    </div>
                )}

                <div className="p-6">
                    {/* STEP 1: Warning */}
                    {step === 'warning' && (
                        <div className="flex flex-col gap-4">
                            <p className="text-[#ccc] text-[14px] leading-relaxed">
                                This action cannot be undone. This will permanently <span className="text-red-400 font-medium">delete your project</span>. Including:
                            </p>
                            <ul className="list-disc list-inside text-[#888] text-[14px] space-y-1 ml-1">
                                <li>Any deployments made with Deverse</li>
                                <li>All preview links</li>
                                <li>All generated code and assets</li>
                                <li>Database records and user data</li>
                            </ul>

                            <div className="flex justify-end gap-3 mt-4">
                                <button
                                    onClick={onClose}
                                    className="px-4 py-2 text-[#ccc] text-[13px] hover:text-white transition-colors bg-[#252525] hover:bg-[#333] rounded-md border border-[#333]"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleInitialContinue}
                                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-[13px] rounded-md transition-colors font-medium border border-transparent shadow-lg shadow-red-900/20"
                                >
                                    Continue
                                </button>
                            </div>
                        </div>
                    )}

                    {/* STEP 2: Confirmation */}
                    {step === 'confirmation' && (
                        <div className="flex flex-col gap-4">
                            <p className="text-[#ccc] text-[14px]">
                                To confirm deletion, please type the exact project name:
                                <br />
                                <span className="text-white font-mono bg-[#252525] px-1.5 py-0.5 rounded text-[13px] mt-2 inline-block border border-[#333]">
                                    {projectName}
                                </span>
                            </p>

                            <input
                                type="text"
                                value={confirmInput}
                                onChange={(e) => setConfirmInput(e.target.value)}
                                placeholder="Enter project name"
                                className="w-full px-4 py-2.5 bg-[#0a0a0a] border border-[#333] rounded-md text-white text-[14px] focus:outline-none focus:border-red-500/50 focus:ring-1 focus:ring-red-500/50 transition-all font-mono"
                                autoFocus
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && confirmInput === projectName) {
                                        handleFinalDelete();
                                    }
                                }}
                            />

                            {error && (
                                <div className="flex items-center gap-2 text-red-400 text-[13px] bg-red-900/10 p-2 rounded border border-red-900/20">
                                    <ExclamationTriangleIcon className="w-4 h-4 flex-shrink-0" />
                                    <span>{error}</span>
                                </div>
                            )}

                            <div className="flex items-center gap-2 text-amber-500/80 text-[12px] mt-1">
                                <ExclamationTriangleIcon className="w-4 h-4" />
                                <span>This action is irreversible!</span>
                            </div>

                            <div className="flex justify-between items-center mt-4">
                                <button
                                    onClick={() => setStep('warning')}
                                    className="text-[#666] text-[13px] hover:text-white transition-colors px-2 py-1"
                                >
                                    Back
                                </button>
                                <button
                                    onClick={handleFinalDelete}
                                    disabled={confirmInput !== projectName}
                                    className={`px-4 py-2 text-white text-[13px] rounded-md transition-all font-medium border ${confirmInput === projectName
                                            ? 'bg-red-600 hover:bg-red-700 border-transparent shadow-lg shadow-red-900/20 cursor-pointer'
                                            : 'bg-[#252525] text-[#555] border-[#333] cursor-not-allowed'
                                        }`}
                                >
                                    Delete project
                                </button>
                            </div>
                        </div>
                    )}

                    {/* STEP 3: Deleting */}
                    {step === 'deleting' && (
                        <div className="flex flex-col items-center justify-center py-8">
                            <div className="relative w-16 h-16 mb-6">
                                <div className="absolute inset-0 border-4 border-[#333] rounded-full"></div>
                                <div className="absolute inset-0 border-4 border-t-white border-r-transparent border-b-transparent border-l-transparent rounded-full animate-spin"></div>
                            </div>

                            <h3 className="text-white text-[16px] font-medium mb-2">Deleting Project</h3>
                            <p className="text-[#888] text-[14px] animate-pulse">
                                {LOADING_MESSAGES[loadingMessageIndex]}
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
