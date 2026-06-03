'use client';

/**
 * PreviewUnavailable - Fallback UI when preview iframe fails
 *
 * Shown when:
 * 1. Build errors prevent the Next.js app from rendering
 * 2. Runtime errors crash the app
 * 3. Penpal connection fails
 *
 * @see implementation_plan.md Phase 1
 */

import { AlertCircle, RotateCcw, Terminal, ExternalLink } from 'lucide-react';
import type { PreviewError } from '@/types/preload';

// ============================================================================
// Props
// ============================================================================

interface PreviewUnavailableProps {
    /** The error that caused the preview to become unavailable */
    error: PreviewError | null;
    /** Callback when user clicks retry */
    onRetry?: () => void;
    /** Optional URL to open in external browser */
    previewUrl?: string;
}

// ============================================================================
// Error Type Labels
// ============================================================================

const errorTypeLabels: Record<string, string> = {
    BUILD_ERROR: 'Build Error',
    RUNTIME_ERROR: 'Runtime Error',
    PROMISE_REJECTION: 'Unhandled Promise Rejection',
    CONNECTION_FAILED: 'Connection Failed',
    UNKNOWN: 'Unknown Error',
};

// ============================================================================
// Component
// ============================================================================

export function PreviewUnavailable({
    error,
    onRetry,
    previewUrl,
}: PreviewUnavailableProps) {
    const errorType = error?.type ? errorTypeLabels[error.type] : 'Preview Error';

    return (
        <div className="flex flex-col items-center justify-center h-full bg-gray-950 p-6">
            {/* Error Icon */}
            <div className="relative mb-6">
                <div className="absolute inset-0 bg-red-500/20 blur-xl rounded-full" />
                <AlertCircle className="relative w-16 h-16 text-red-400" />
            </div>

            {/* Title */}
            <h2 className="text-xl font-semibold text-white mb-2">
                Preview Unavailable
            </h2>

            {/* Error Type Badge */}
            <div className="flex items-center gap-2 mb-4">
                <span className="px-2 py-1 text-xs font-medium bg-red-500/20 text-red-400 rounded">
                    {errorType}
                </span>
            </div>

            {/* Error Message */}
            <div className="max-w-md text-center mb-6">
                <p className="text-gray-400 text-sm">
                    {error?.message || 'An error occurred while loading the preview.'}
                </p>
                {error?.source && (
                    <p className="text-gray-500 text-xs mt-2 font-mono">
                        {error.source}
                        {error.line && `:${error.line}`}
                        {error.col && `:${error.col}`}
                    </p>
                )}
            </div>

            {/* Stack Trace (collapsible) */}
            {error?.stack && (
                <details className="w-full max-w-md mb-6">
                    <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-400 flex items-center gap-1">
                        <Terminal className="w-3 h-3" />
                        View Stack Trace
                    </summary>
                    <pre className="mt-2 p-3 bg-gray-900 rounded text-xs text-gray-400 overflow-x-auto max-h-40 overflow-y-auto font-mono">
                        {error.stack}
                    </pre>
                </details>
            )}

            {/* Action Buttons */}
            <div className="flex gap-3">
                {onRetry && (
                    <button
                        onClick={onRetry}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors text-sm font-medium"
                    >
                        <RotateCcw className="w-4 h-4" />
                        Retry
                    </button>
                )}
                {previewUrl && (
                    <a
                        href={previewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg transition-colors text-sm"
                    >
                        <ExternalLink className="w-4 h-4" />
                        Open in Browser
                    </a>
                )}
            </div>

            {/* Help Text */}
            <p className="text-gray-600 text-xs mt-6 text-center max-w-sm">
                This usually happens when there's a build or syntax error in your code.
                Check the console or terminal for more details.
            </p>
        </div>
    );
}

export default PreviewUnavailable;
