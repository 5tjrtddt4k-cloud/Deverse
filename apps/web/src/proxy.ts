import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { dashboardMiddleware } from '@/middlewares/dashboard';

export default function proxy(request: NextRequest) {
    const { pathname } = request.nextUrl;
    const token = request.cookies.get('access_token');

    // 1. Smart Root Routing: Rewrite / to /dashboard if authenticated
    if (pathname === '/') {
        if (token) {
            return NextResponse.rewrite(new URL('/dashboard', request.url));
        }
        // Show landing page for unauthenticated users
        return NextResponse.next();
    }

    // 2. Redirect /dashboard to / for authenticated users (Canonical URL)
    if (pathname === '/dashboard' && token) {
        return NextResponse.redirect(new URL('/', request.url));
    }

    // 3. Protected Routes: Delegate to dashboardMiddleware
    if (
        pathname.startsWith('/dashboard') ||
        pathname.startsWith('/projects') ||
        pathname.startsWith('/create-project') ||
        pathname.startsWith('/settings') ||
        pathname.startsWith('/editor') ||
        pathname.startsWith('/setup')
    ) {
        return dashboardMiddleware(request);
    }

    return NextResponse.next();
}

export const config = {
    matcher: [
        '/',
        '/dashboard/:path*',
        '/projects/:path*',
        '/create-project/:path*',
        '/settings/:path*',
        '/editor/:path*',
        '/setup/:path*'
    ],
};
