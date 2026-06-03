import { useCallback, useRef } from 'react';

export function useSSEToken() {
    // Use refs instead of state to avoid triggering re-renders (and
    // recreating the callback) when the cached token changes.
    const tokenRef = useRef<string | null>(null);
    const expiresAtRef = useRef<number>(0);
    // Deduplicate concurrent fetches — if a fetch is already in-flight,
    // return the same promise instead of firing another HTTP request.
    const pendingRef = useRef<Promise<string> | null>(null);

    const getSSEToken = useCallback(async () => {
        // Return cached token if still valid (with 30s buffer)
        if (tokenRef.current && Date.now() < expiresAtRef.current - 30000) {
            return tokenRef.current;
        }

        // If a fetch is already in progress, piggyback on it
        if (pendingRef.current) {
            return pendingRef.current;
        }

        const promise = (async () => {
            try {
                const response = await import('axios').then(m => m.default.post('/api/auth/sse-token'));
                const { token, expires_in } = response.data;

                tokenRef.current = token;
                expiresAtRef.current = Date.now() + (expires_in * 1000);

                return token;
            } catch (error) {
                console.error('Failed to fetch SSE token:', error);
                throw error;
            } finally {
                pendingRef.current = null;
            }
        })();

        pendingRef.current = promise;
        return promise;
    }, []); // Stable — no dependencies that change

    return { getSSEToken };
}
