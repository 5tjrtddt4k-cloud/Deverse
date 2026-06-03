
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { API_URL } from '@/config/env';

export async function POST(request: Request) {
    try {
        // Forward to real backend
        // We need to pass the Cookie header manually since we are in a server-side route
        const cookieStore = await cookies();
        const cookieHeader = cookieStore.toString();

        const res = await fetch(`${API_URL}/api/auth/sse-token/`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Cookie': cookieHeader
            },
        });

        const data = await res.json();

        if (!res.ok) {
            console.error('Backend SSE Token Error:', res.status, data);
            return NextResponse.json(data, { status: res.status });
        }

        return NextResponse.json(data);

    } catch (error) {
        console.error('SSE Token Proxy Error:', error);
        return NextResponse.json(
            { message: 'Internal server error fetching SSE token' },
            { status: 500 }
        );
    }
}
