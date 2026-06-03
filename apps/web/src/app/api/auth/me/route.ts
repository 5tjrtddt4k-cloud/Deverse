import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { API_URL } from '@/config/env';

export async function GET(request: Request) {
    try {
        const cookieStore = await cookies();
        const cookieHeader = cookieStore.toString();

        const res = await fetch(`${API_URL}/api/auth/me/`, {
            headers: {
                'Content-Type': 'application/json',
                'Cookie': cookieHeader
            },
        });

        const data = await res.json();

        if (!res.ok) {
            return NextResponse.json(data, { status: res.status });
        }

        return NextResponse.json(data);

    } catch (error) {
        console.error('Auth Check Proxy Error:', error);
        return NextResponse.json(
            { message: 'Internal server error checking session' },
            { status: 500 }
        );
    }
}
