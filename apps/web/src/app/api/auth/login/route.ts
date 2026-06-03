import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

import { API_URL } from '@/config/env';

export async function POST(request: Request) {
    try {
        const body = await request.json();

        // Forward to real backend
        const backendUrl = API_URL;
        const res = await fetch(`${backendUrl}/api/auth/login/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });

        const data = await res.json();

        if (!res.ok) {
            console.error('Backend Login Error:', res.status, JSON.stringify(data));
            return NextResponse.json(data, { status: res.status });
        }

        // Create response
        const response = NextResponse.json({
            success: true,
            user: data.user,
            access: data.access // Optional: return for immediate use
        });

        // 1. Set explicit access_token cookie
        response.cookies.set({
            name: 'access_token',
            value: data.access,
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/',
            maxAge: 60 * 60 * 24 // 24 hours
        });

        // 2. Forward other important cookies from backend (like refresh_token, csrftoken)
        // Note: fetch in Node/Next doesn't automatically merge Set-Cookie headers, we must extracting manually
        const setCookieHeader = res.headers.get('set-cookie');
        if (setCookieHeader) {
            // This is a simplified forwarding. In complex cases, we might need to parse multiple Set-Cookie headers.
            // However, since we are setting access_token explicitly above, we mainly care about refresh_token here.

            // NOTE: Next.js 'cookies()' API is the preferred way to set cookies. 
            // Parsing raw Set-Cookie string is complex because it can be comma-separated or multiple headers.
            // A safer bet if we can't easily parse is to rely on the backend's contract.

            // Since we know the backend sets 'refresh_token' and 'csrftoken', and we want to ensure they are set:
            // If we can't easily parse them from 'fetch' response object (which merges them into one string sometimes),
            // We might miss them.

            // Strategy: If the backend returns them in body? No.
            // Strategy: If we trust 'route.ts' is just a proxy, maybe we should pipe headers?

            // Let's trying to parse commonly used 'refresh_token' if present in the header string
            if (setCookieHeader.includes('refresh_token')) {
                // It's too risky to parse raw string without a library in this environment. 
                // Recommendation: Just log it for now and assume the browser *might* see it if we forwarded headers, 
                // but we are creating a NEW response.

                // CRITICAL FIX: We MUST manually forward the Set-Cookie header to the client response
                // by appending it to the response headers.
                response.headers.set('Set-Cookie', setCookieHeader);
            }
        }

        return response;

    } catch (error) {
        console.error('Login proxy error:', error);
        return NextResponse.json(
            { message: 'Internal server error during login' },
            { status: 500 }
        );
    }
}
