'use client';

import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';

// Skip SSR for the entire editor — it's inherently client-only.
// This eliminates hydration mismatches from makePersistable restoring
// localStorage values before React hydration completes.
const EditorContent = dynamic(() => import('@/components/editor/EditorContent'), {
    ssr: false,
    loading: () => <EditorSkeleton />,
});

function EditorSkeleton() {
    return (
        <div className="h-screen flex flex-col bg-[#0a0a0a] overflow-hidden">
            <div className="h-12 border-b border-[#1a1a1a]" />
            <div className="flex-1 flex">
                <div className="w-12 border-r border-[#1a1a1a]" />
                <div className="flex-1 flex items-center justify-center">
                    <div className="animate-pulse text-[#333] text-sm">Loading editor...</div>
                </div>
            </div>
        </div>
    );
}

export default function EditorPage() {
    const params = useParams();
    const projectId = params?.id as string;

    return <EditorContent projectId={projectId} />;
}
