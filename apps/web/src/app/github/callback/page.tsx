'use client';

import { Suspense, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { FaGithub } from 'react-icons/fa';

function GithubCallbackContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const status = searchParams.get('status');
    const error = searchParams.get('error');
    const nextPath = searchParams.get('next');

    useEffect(() => {
        // Redirect back to dashboard (or the initiating page) after a short delay
        const timer = setTimeout(() => {
            if (nextPath) {
                router.push(nextPath);
            } else {
                router.push('/projects');
            }
        }, 3000);

        return () => clearTimeout(timer);
    }, [router, nextPath]);

    return (
        <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center p-4">
            <div className="max-w-md w-full bg-[#111] border border-[#2a2a2a] rounded-xl p-8 text-center shadow-2xl">
                <FaGithub className="w-16 h-16 mx-auto mb-6 text-white" />

                {status === 'success' || status === 'installed' || status === 'already_connected' ? (
                    <div>
                        <h2 className="text-2xl font-medium text-white mb-2">
                            {status === 'installed' ? 'GitHub Connected!' : 'Successfully Connected!'}
                        </h2>
                        <p className="text-gray-400 mb-6">
                            {status === 'installed'
                                ? 'Your GitHub account has been connected to Deverse.'
                                : status === 'already_connected'
                                    ? 'Your GitHub account is already connected.'
                                    : 'Your GitHub account has been linked to DEVERSE.'}
                        </p>
                        <div className="inline-flex items-center gap-2 text-primary font-medium">
                            <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                            Returning to dashboard...
                        </div>
                    </div>
                ) : (
                    <div>
                        <h2 className="text-xl font-medium text-red-400 mb-2">Connection Failed</h2>
                        <p className="text-gray-400 mb-6">{error || 'An error occurred while connecting to GitHub. Please try again.'}</p>
                        <button
                            onClick={() => router.push('/projects')}
                            className="bg-white text-black px-6 py-2 rounded-md font-medium hover:bg-gray-200 transition-colors"
                        >
                            Return to Dashboard
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function GithubCallbackPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center p-4">
                <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            </div>
        }>
            <GithubCallbackContent />
        </Suspense>
    );
}
