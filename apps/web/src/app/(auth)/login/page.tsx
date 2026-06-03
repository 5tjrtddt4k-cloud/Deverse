'use client';

import { useActionState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import axiosInstance from '@/libs/axios';

// Auth Components
import AuthBackground from '@/components/auth/AuthBackground';
import AlphaBadge from '@/components/auth/AlphaBadge';
import SocialLoginButton from '@/components/auth/SocialLoginButton';
import AuthInput from '@/components/auth/AuthInput';
import Divider from '@/components/auth/Divider';

// Define the state type for our action
type ActionState = {
    message: string;
    error?: boolean;
};

// Initial state
const initialState: ActionState = {
    message: '',
    error: false,
};

// Server action (simulated for client-side axios use within useActionState pattern)
async function loginAction(prevState: ActionState, formData: FormData): Promise<ActionState> {
    const email = formData.get('email');
    const password = formData.get('password');
    const remember_me = formData.get('remember_me') === 'on';

    try {
        const payload = {
            email,
            password,
            remember_me
        };

        console.log('Sending payload to:', `/api/auth/login/`);

        // Use plain axios to hit the Next.js API route (Same Origin)
        // This avoids the baseURL set in axiosInstance (which points to Django)
        const response = await import('axios').then(m => m.default.post(`/api/auth/login`, payload));

        // Success (2xx)
        const token = response.data.access || response.data.token || 'mock-token';
        return { message: 'Login successful!', error: false };

    } catch (error: any) {
        console.error('Login error:', error);
        // Handle API errors gracefully
        const errorMessage = error.response?.data?.detail || error.response?.data?.message || 'Invalid credentials';
        return { message: errorMessage, error: true };
    }
}

function LoginForm() {
    const [state, formAction, isPending] = useActionState(loginAction, initialState);
    const router = useRouter();
    const searchParams = useSearchParams();
    const urlError = searchParams.get('error');

    const errorMap: Record<string, string> = {
        'account_exists': 'Email already in use with a different provider.',
        'missing_code': 'Authentication failed (missing code).',
        'token_exchange_failed': 'Authentication failed (token exchange).',
        'account_link_failed': 'Failed to link account.',
    };
    const displayError = urlError ? errorMap[urlError] || 'Authentication failed.' : null;

    useEffect(() => {
        if (state.message === 'Login successful!' && !state.error) {
            router.push('/');
        }
    }, [state, router]);

    return (
        <div className="flex min-h-screen w-full bg-[#101010] text-white">
            {/* Left Side - Form */}
            <div className="flex w-[40%] flex-col justify-center px-8 lg:w-1/2 lg:px-36">
                {/* Alpha Badge */}
                <div className="mb-8">
                    <AlphaBadge />
                </div>

                {/* Header */}
                <h1 className="mb-10 text-4xl font-light tracking-tight text-white">
                    Welcome to Deverse
                </h1>

                {/* Social Login */}
                <div className="flex gap-4">
                    <SocialLoginButton provider="github" />
                    <SocialLoginButton provider="google" />
                </div>

                {/* Divider */}
                <Divider />

                {displayError && (
                    <div className="mb-4 rounded-md bg-red-500/10 p-3 text-sm text-red-500 border border-red-500/20">
                        {displayError}
                    </div>
                )}

                {/* Form */}
                <form action={formAction} className="space-y-6">
                    <AuthInput
                        id="email"
                        name="email"
                        type="email"
                        label="Email Id"
                        required
                        autoComplete="email"
                    />

                    <AuthInput
                        id="password"
                        name="password"
                        type="password"
                        label="Password"
                        required
                        autoComplete="current-password"
                        rightLabel={
                            <Link
                                href="/forgot-password"
                                className="text-xs text-[#5b6ef5] hover:text-[#7b8ef5] transition-colors"
                            >
                                Forgot password ?
                            </Link>
                        }
                    />

                    {state.message && (
                        <div className={`text-sm ${state.error ? 'text-red-500' : 'text-green-500'}`}>
                            {state.message}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={isPending}
                        className="w-full rounded-lg bg-[#5b6ef5] py-3.5 text-sm font-medium text-white transition-all duration-200 hover:bg-[#4b5ee5] disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isPending ? 'Logging in...' : 'Login'}
                    </button>
                </form>

                {/* Footer */}
                <p className="mt-8 text-center text-sm text-gray-500">
                    Don&apos;t have an account?{' '}
                    <Link
                        href="/register"
                        className="text-gray-300 hover:text-white border-b border-gray-500 hover:border-white transition-colors"
                    >
                        Create your account
                    </Link>
                </p>
            </div>

            {/* Right Side - Visual */}
            <div className="hidden w-[60%] lg:block">
                <AuthBackground />
            </div>
        </div>
    );
}

export default function LoginPage() {
    return (
        <Suspense fallback={<div className="min-h-screen bg-[#101010]" />}>
            <LoginForm />
        </Suspense>
    );
}
