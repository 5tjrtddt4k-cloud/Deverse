'use client';

/**
 * Editor Error Boundary
 * 
 * React error boundary component that catches errors in the editor
 * and displays a user-friendly fallback UI with retry options.
 */

import { Component, ReactNode } from 'react';
import { ExclamationTriangleIcon, ArrowPathIcon } from '@heroicons/react/24/outline';

// ============================================================================
// Types
// ============================================================================

interface Props {
    children: ReactNode;
    /** Optional custom fallback UI */
    fallback?: ReactNode;
    /** Called when an error is caught */
    onError?: (error: Error, errorInfo: React.ErrorInfo) => void;
}

interface State {
    hasError: boolean;
    error?: Error;
    errorInfo?: React.ErrorInfo;
}

// ============================================================================
// Component
// ============================================================================

export class EditorErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
        console.error('[EditorErrorBoundary] Caught error:', error);
        console.error('[EditorErrorBoundary] Component stack:', errorInfo.componentStack);

        // Store error info for display
        this.setState({ errorInfo });

        // Call optional error handler
        this.props.onError?.(error, errorInfo);

        // TODO: Optionally send error to logging service
        // reportError(error, errorInfo);
    }

    handleRetry = () => {
        this.setState({ hasError: false, error: undefined, errorInfo: undefined });
    };

    handleReload = () => {
        window.location.reload();
    };

    render() {
        if (this.state.hasError) {
            // Return custom fallback if provided
            if (this.props.fallback) {
                return this.props.fallback;
            }

            // Default error UI
            return (
                <div className="flex flex-col items-center justify-center h-full bg-[#0a0a0a] p-8">
                    {/* Error Icon */}
                    <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mb-5">
                        <ExclamationTriangleIcon className="w-8 h-8 text-red-400" />
                    </div>

                    {/* Title */}
                    <h2 className="text-xl font-semibold text-white mb-2">
                        Something went wrong
                    </h2>

                    {/* Error Message */}
                    <p className="text-gray-400 text-center mb-2 max-w-md">
                        {this.state.error?.message || 'An unexpected error occurred in the editor.'}
                    </p>

                    {/* Technical Details (collapsed by default) */}
                    {this.state.error && (
                        <details className="mb-6 max-w-lg w-full">
                            <summary className="text-gray-500 text-xs cursor-pointer hover:text-gray-400 transition-colors">
                                Show technical details
                            </summary>
                            <pre className="mt-2 p-3 bg-[#111] rounded text-[10px] text-gray-500 overflow-auto max-h-40 font-mono">
                                {this.state.error.stack}
                            </pre>
                        </details>
                    )}

                    {/* Action Buttons */}
                    <div className="flex gap-3">
                        <button
                            onClick={this.handleRetry}
                            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 rounded-lg text-white text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                        >
                            <ArrowPathIcon className="w-4 h-4" />
                            Try Again
                        </button>
                        <button
                            onClick={this.handleReload}
                            className="px-4 py-2.5 bg-[#222] hover:bg-[#333] border border-[#333] rounded-lg text-gray-300 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-gray-500/50"
                        >
                            Reload Page
                        </button>
                    </div>

                    {/* Help Link */}
                    <p className="text-gray-600 text-xs mt-6">
                        If this persists, please{' '}
                        <a href="#" className="text-blue-500 hover:underline">
                            report the issue
                        </a>
                    </p>
                </div>
            );
        }

        return this.props.children;
    }
}

// ============================================================================
// Functional Wrapper for convenient usage
// ============================================================================

interface ErrorFallbackProps {
    error: Error;
    onRetry: () => void;
}

/**
 * Minimal error fallback component for inline use.
 */
export function ErrorFallback({ error, onRetry }: ErrorFallbackProps) {
    return (
        <div className="flex flex-col items-center justify-center p-6 bg-red-500/10 border border-red-500/20 rounded-lg">
            <ExclamationTriangleIcon className="w-6 h-6 text-red-400 mb-2" />
            <p className="text-red-300 text-sm mb-3">{error.message}</p>
            <button
                onClick={onRetry}
                className="px-3 py-1.5 bg-red-500/20 hover:bg-red-500/30 rounded text-red-300 text-xs transition-colors"
            >
                Retry
            </button>
        </div>
    );
}

export default EditorErrorBoundary;
