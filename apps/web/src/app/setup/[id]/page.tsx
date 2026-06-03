'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { CheckIcon, ArrowPathIcon } from '@heroicons/react/24/solid';
import axiosInstance from '@/libs/axios';

interface SetupStatus {
    status: 'pending' | 'initializing' | 'ready' | 'failed';
    progress: number;
    current_step: string;
    error_message: string | null;
}

const SETUP_STEPS = [
    { id: 1, name: 'Validating project configuration', progressAt: 5 },
    { id: 2, name: 'Cloning repositories', progressAt: 15 },
    { id: 3, name: 'Creating development environment', progressAt: 25 },
    { id: 4, name: 'Setting up database', progressAt: 35 },
    { id: 5, name: 'Configuring environment variables', progressAt: 45 },
    { id: 6, name: 'Building containers', progressAt: 55 },
    { id: 7, name: 'Starting services', progressAt: 65 },
    { id: 8, name: 'Installing backend dependencies', progressAt: 75 },
    { id: 9, name: 'Installing frontend dependencies', progressAt: 85 },
    { id: 10, name: 'Finishing setup', progressAt: 95 },
    { id: 11, name: 'Done', progressAt: 100 },
];

export default function ProjectSetupPage() {
    const router = useRouter();
    const params = useParams();
    const projectId = params.id as string;

    const [status, setStatus] = useState<SetupStatus>({
        status: 'pending',
        progress: 0,
        current_step: 'Initializing...',
        error_message: null,
    });
    const [isRetrying, setIsRetrying] = useState(false);

    const fetchStatus = useCallback(async () => {
        try {
            const response = await axiosInstance.get(`/api/projects/${projectId}/status/`);

            setStatus(response.data);

            // Redirect to editor when ready
            if (response.data.status === 'ready') {
                router.push(`/editor/${projectId}`);
            }
        } catch (err) {
            console.error('Failed to fetch status:', err);
        }
    }, [projectId, router]);

    // Poll for status every 2 seconds
    useEffect(() => {
        fetchStatus(); // Initial fetch

        const interval = setInterval(() => {
            if (status.status !== 'ready' && status.status !== 'failed') {
                fetchStatus();
            }
        }, 2000);

        return () => clearInterval(interval);
    }, [fetchStatus, status.status]);

    const handleRetry = async () => {
        setIsRetrying(true);
        try {
            await axiosInstance.post(`/api/projects/${projectId}/recreate/`);

            setStatus({
                status: 'pending',
                progress: 0,
                current_step: 'Retrying setup...',
                error_message: null,
            });
        } catch (err) {
            console.error('Failed to retry:', err);
        } finally {
            setIsRetrying(false);
        }
    };

    const getStepStatus = (step: typeof SETUP_STEPS[0]) => {
        if (status.progress >= step.progressAt) return 'completed';
        if (status.progress >= step.progressAt - 10) return 'active';
        return 'pending';
    };

    return (
        <div className="min-h-screen bg-[#0a0a0a] flex">
            {/* Left Panel - Status */}
            <div className="w-1/2 p-12 flex flex-col justify-center">
                <div className="max-w-md">
                    {/* Logo */}
                    <div className="mb-8">
                        <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center">
                            <span className="text-white font-bold text-lg">D</span>
                        </div>
                    </div>

                    {/* Header */}
                    <h1 className="text-white text-[24px] font-semibold mb-2">
                        Your workspace is on its way
                    </h1>
                    <p className="text-[#666] text-[14px] mb-8">
                        To prevent any issues, avoid reloading this page.
                    </p>

                    {/* Steps */}
                    <div className="space-y-4">
                        {SETUP_STEPS.map((step) => {
                            const stepStatus = getStepStatus(step);
                            return (
                                <div
                                    key={step.id}
                                    className="flex items-center gap-3"
                                >
                                    {/* Icon */}
                                    <div className="flex-shrink-0 w-5 h-5 flex items-center justify-center">
                                        {stepStatus === 'completed' ? (
                                            <CheckIcon className="w-5 h-5 text-blue-500" />
                                        ) : stepStatus === 'active' ? (
                                            <div className="w-4 h-4 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
                                        ) : (
                                            <div className="w-1.5 h-1.5 rounded-full bg-[#444]" />
                                        )}
                                    </div>

                                    {/* Step Name */}
                                    <span
                                        className={`text-[14px] ${stepStatus === 'completed'
                                            ? 'text-white'
                                            : stepStatus === 'active'
                                                ? 'text-white'
                                                : 'text-[#555]'
                                            }`}
                                    >
                                        {step.name}
                                    </span>
                                </div>
                            );
                        })}
                    </div>

                    {/* Error State */}
                    {status.status === 'failed' && (
                        <div className="mt-8 p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
                            <p className="text-red-400 text-[13px] mb-3">
                                {status.error_message || 'Setup failed. Please try again.'}
                            </p>
                            <button
                                onClick={handleRetry}
                                disabled={isRetrying}
                                className="flex items-center gap-2 px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-400 text-[13px] rounded-lg transition-colors disabled:opacity-50"
                            >
                                <ArrowPathIcon className={`w-4 h-4 ${isRetrying ? 'animate-spin' : ''}`} />
                                {isRetrying ? 'Retrying...' : 'Retry Setup'}
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Right Panel - Preview */}
            <div className="w-1/2 bg-[#111] flex items-center justify-center p-12">
                <div
                    className="w-full max-w-lg aspect-[4/3] rounded-xl overflow-hidden shadow-2xl"
                    style={{
                        background: `
                            radial-gradient(ellipse 100% 80% at 50% 100%, rgba(0, 100, 255, 0.8) 0%, rgba(0, 60, 200, 0.5) 30%, transparent 60%),
                            radial-gradient(ellipse 80% 50% at 50% 90%, rgba(20, 80, 220, 0.6) 0%, transparent 50%),
                            linear-gradient(180deg, #0a0a18 0%, #0f0f20 50%, #101028 100%)
                        `,
                    }}
                >
                    {/* Mock editor UI */}
                    <div className="h-full flex flex-col">
                        {/* Mock title bar */}
                        <div className="h-8 bg-[#1a1a1a] flex items-center px-3 gap-1.5">
                            <div className="w-2.5 h-2.5 rounded-full bg-[#ff5f57]" />
                            <div className="w-2.5 h-2.5 rounded-full bg-[#febc2e]" />
                            <div className="w-2.5 h-2.5 rounded-full bg-[#28c840]" />
                        </div>
                        {/* Mock content */}
                        <div className="flex-1 flex items-center justify-center">
                            <div className="text-white/30 text-sm">
                                Loading workspace...
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
