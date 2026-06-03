'use client';

import { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import axios from 'axios';
import { API_URL } from '@/config/env';

// Components
import AuthBackground from '@/components/auth/AuthBackground';
import AlphaBadge from '@/components/auth/AlphaBadge';
import Divider from '@/components/auth/Divider';

function VerifyEmailContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const token = searchParams.get('token');

    const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
    const [message, setMessage] = useState('Verifying your email...');

    useEffect(() => {
        if (!token) {
            setStatus('error');
            setMessage('Invalid verification link. Token is missing.');
            return;
        }

        const verifyEmail = async () => {
            try {
                // Call backend directly since this doesn't set cookies, just verifies status
                await axios.post(`${API_URL}/api/auth/verify-email/`, { token });
                setStatus('success');
                setMessage('Email verified successfully! You can now log in.');

                // Redirect to login after 3 seconds
                setTimeout(() => {
                    router.push('/login');
                }, 3000);
            } catch (error: any) {
                console.error('Verification error:', error);
                const errorMsg = error.response?.data?.error || 'Verification failed. The link may have expired.';
                setStatus('error');
                setMessage(errorMsg);
            }
        };

        verifyEmail();
    }, [token, router]);

    return (
        <div className="flex w-[40%] flex-col justify-center px-8 lg:w-1/2 lg:px-36">
            {/* Alpha Badge */}
            <div className="mb-8">
                <AlphaBadge />
            </div>

            {/* Header */}
            <h1 className="mb-6 text-4xl font-light tracking-tight text-white">
                Email Verification
            </h1>

            <Divider />

            {/* Status Content */}
            <div className="mt-8 space-y-6">
                <div className={`p-4 rounded-lg border ${status === 'verifying' ? 'bg-blue-900/20 border-blue-800 text-blue-200' :
                        status === 'success' ? 'bg-green-900/20 border-green-800 text-green-200' :
                            'bg-red-900/20 border-red-800 text-red-200'
                    }`}>
                    <div className="flex items-center gap-3">
                        {status === 'verifying' && (
                            <div className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                        )}
                        {status === 'success' && (
                            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                        )}
                        {status === 'error' && (
                            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        )}
                        <p className="font-medium">{message}</p>
                    </div>
                </div>

                {status === 'success' && (
                    <p className="text-gray-400">
                        Redirecting to login in 3 seconds...
                        <br />
                        <Link href="/login" className="text-[#5b6ef5] hover:text-[#7b8ef5] underline">
                            Click here if you are not redirected
                        </Link>
                    </p>
                )}

                {status === 'error' && (
                    <div className="space-y-4">
                        <p className="text-gray-400">
                            Please request a new verification link from the login page or contact support.
                        </p>
                        <Link
                            href="/login"
                            className="inline-block rounded-lg bg-[#5b6ef5] px-6 py-2 text-sm font-medium text-white transition-all duration-200 hover:bg-[#4b5ee5]"
                        >
                            Back to Login
                        </Link>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function VerifyEmailPage() {
    return (
        <div className="flex min-h-screen w-full bg-[#101010] text-white">
            <Suspense fallback={<div className="text-white p-10">Loading...</div>}>
                <VerifyEmailContent />
            </Suspense>

            {/* Right Side - Visual */}
            <div className="hidden w-[60%] lg:block">
                <AuthBackground />
            </div>
        </div>
    );
}
