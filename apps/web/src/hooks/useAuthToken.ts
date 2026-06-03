import { useState, useEffect } from 'react';
import axiosInstance from '@/libs/axios';

export function useAuthToken() {
    const [token, setToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchToken = async () => {
            try {
                const response = await axiosInstance.get('/api/auth/token');
                setToken(response.data.token);
            } catch (error) {
                // Silectly fail if not logged in
                setToken(null);
            } finally {
                setLoading(false);
            }
        };

        fetchToken();
    }, []);

    return { token, loading };
}
