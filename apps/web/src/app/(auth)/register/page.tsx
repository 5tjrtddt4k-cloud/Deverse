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

// Register action
async function registerAction(prevState: ActionState, formData: FormData): Promise<ActionState> {
    const name = formData.get('name');
    const email = formData.get('email');
    const password = formData.get('password');
    const confirmPassword = formData.get('confirmPassword');

    if (password !== confirmPassword) {
        return { message: 'Passwords do not match', error: true };
    }

    try {
        const payload = { full_name: name, email, password };

        const response = await axiosInstance.post(`/api/auth/register/`, payload);

        // If we get here, status is 2xx
        return { message: 'Account created successfully!', error: false };

    } catch (error: any) {
        console.error('Register error:', error);
        const errorMessage = error.response?.data?.detail || error.response?.data?.message || 'Registration failed';
        return { message: errorMessage, error: true };
    }


}

function RegisterForm() {
    const [state, formAction, isPending] = useActionState(registerAction, initialState);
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
        if (state.message === 'Account created successfully!' && !state.error) {
            router.push('/login');
        }
    }, [state, router]);

    return (
        <div className="flex min-h-screen w-full bg-[#0a0a0a] text-white">
            {/* Left Side - Form */}
            <div className="flex w-full flex-col justify-center px-8 lg:w-1/2 lg:px-24">
                {/* Alpha Badge */}
                <div className="mb-8">
                    <AlphaBadge />
                </div>

                {/* Header */}
                <h1 className="mb-10 text-4xl font-light tracking-tight text-white">
                    Create your account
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
                <form action={formAction} className="space-y-5">
                    <AuthInput
                        id="name"
                        name="name"
                        type="text"
                        label="Full Name"
                        required
                        autoComplete="name"
                    />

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
                        autoComplete="new-password"
                    />

                    <AuthInput
                        id="confirmPassword"
                        name="confirmPassword"
                        type="password"
                        label="Confirm Password"
                        required
                        autoComplete="new-password"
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
                        {isPending ? 'Creating account...' : 'Create Account'}
                    </button>
                </form>

                {/* Footer */}
                <p className="mt-8 text-center text-sm text-gray-500">
                    Already have an account?{' '}
                    <Link
                        href="/login"
                        className="text-gray-300 hover:text-white border-b border-gray-500 hover:border-white transition-colors"
                    >
                        Sign in
                    </Link>
                </p>
            </div>

            {/* Right Side - Visual */}
            <div className="hidden w-1/2 lg:block">
                <AuthBackground />
            </div>
        </div>
    );
}

export default function RegisterPage() {
    return (
        <Suspense fallback={<div className="min-h-screen bg-[#0a0a0a]" />}>
            <RegisterForm />
        </Suspense>
    );
}
