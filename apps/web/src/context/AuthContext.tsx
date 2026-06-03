'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import axiosInstance from '@/libs/axios';

// Define User type
export interface User {
    id?: string;
    email?: string;
    full_name?: string;
    avatar_url?: string;
    [key: string]: any;
}

// Define Context State
interface AuthContextType {
    user: User | null;
    isLoading: boolean;
    login: (payload: any) => Promise<void>;
    logout: () => void;
    checkSession: () => Promise<void>;
}

// Create Context
const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const router = useRouter();

    // Check session on mount
    const checkSession = useCallback(async () => {
        try {
            // First check for UI flag
            const isLoggedIn = document.cookie.split('; ').some((row) => row.trim().startsWith('logged_in='));

            if (!isLoggedIn) {
                setUser(null);
                setIsLoading(false);
                return;
            }

            // Verify with local proxy which forwards cookies to backend
            // Use dynamic import for axios to avoid intercepted instance
            const axios = (await import('axios')).default;
            const response = await axios.get('/api/auth/me');

            if (response.data.user) {
                setUser(response.data.user);
            } else {
                setUser(null);
            }
        } catch (error) {
            console.error('Session check failed', error);
            setUser(null);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        checkSession();
    }, [checkSession]);

    const login = async (payload: any) => {
        setIsLoading(true);
        try {
            const response = await axiosInstance.post('/api/auth/login/', payload);
            if (response.data) {
                await checkSession();
            }
        } catch (error) {
            console.error('Login failed', error);
            throw error;
        } finally {
            setIsLoading(false);
        }
    };

    const logout = async () => {
        setIsLoading(true);
        try {
            await axiosInstance.post('/api/auth/logout/');
        } catch (error) {
            console.error('Logout failed:', error);
        } finally {
            // Clear the UI flag cookie
            document.cookie = 'logged_in=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT;';
            setUser(null);
            router.replace('/login');
            router.refresh();
            setIsLoading(false);
        }
    };

    const value = {
        user,
        isLoading,
        login,
        logout,
        checkSession
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};

// Hook to use the auth context
export function useAuthContext() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuthContext must be used within an AuthProvider');
    }
    return context;
}
