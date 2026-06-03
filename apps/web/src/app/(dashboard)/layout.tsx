'use client';

import Sidebar from '@/components/dashboard/Sidebar';
import { StoreProvider } from '@/stores';

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <StoreProvider>
            <div className="min-h-screen bg-[#0a0a0a]">
                <Sidebar />
                <main
                    className="min-h-screen"
                    style={{ marginLeft: '18%' }}
                >
                    {children}
                </main>
            </div>
        </StoreProvider>
    );
}
