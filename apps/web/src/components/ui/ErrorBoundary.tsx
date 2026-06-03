'use client';

import { ErrorBoundary as ReactErrorBoundary, FallbackProps } from 'react-error-boundary';

function ErrorFallback({ error, resetErrorBoundary }: { error: Error; resetErrorBoundary: () => void }) {
    return (
        <div role="alert" className="p-4 m-2 border border-red-500/50 rounded bg-red-900/10 backdrop-blur-sm">
            <h3 className="text-red-400 font-bold text-sm mb-1">Component Error</h3>
            <pre className="text-xs text-red-300/80 mb-3 whitespace-pre-wrap font-mono bg-black/20 p-2 rounded overflow-auto max-h-[100px]">
                {error.message}
            </pre>
            <button
                onClick={resetErrorBoundary}
                className="px-3 py-1.5 text-xs font-medium bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 rounded transition-colors"
            >
                Try again
            </button>
        </div>
    );
}

interface ErrorBoundaryProps {
    children: React.ReactNode;
    fallbackRender?: (props: FallbackProps) => React.ReactNode;
    onReset?: () => void;
}

export function ErrorBoundary({ children, fallbackRender, onReset }: ErrorBoundaryProps) {
    return (
        <ReactErrorBoundary
            FallbackComponent={(fallbackRender || ErrorFallback) as any}
            onReset={onReset}
        >
            {children}
        </ReactErrorBoundary>
    );
}
