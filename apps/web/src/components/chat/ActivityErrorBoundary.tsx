'use client';

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
    children: ReactNode;
    fallback?: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

/**
 * P7-11: Error Boundary for Activity Cards
 * 
 * Catches JavaScript errors in child components and displays
 * a fallback UI instead of crashing the entire app.
 */
export class ActivityErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error('ActivityErrorBoundary caught an error:', error, errorInfo);
        // TODO: Send to error reporting service (Sentry, etc.)
    }

    handleRetry = () => {
        this.setState({ hasError: false, error: null });
    };

    render() {
        if (this.state.hasError) {
            if (this.props.fallback) {
                return this.props.fallback;
            }

            return (
                <div className="bg-red-950/20 border border-red-900/30 rounded-lg p-4 my-2">
                    <div className="flex items-center gap-3">
                        <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
                        <div className="flex-1">
                            <p className="text-sm font-medium text-red-300">
                                Something went wrong displaying this activity.
                            </p>
                            <p className="text-xs text-red-400/70 mt-1">
                                {this.state.error?.message || 'Unknown error'}
                            </p>
                        </div>
                        <button
                            onClick={this.handleRetry}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-red-900/30 hover:bg-red-900/50 text-red-300 rounded transition-colors"
                        >
                            <RefreshCw size={12} />
                            Retry
                        </button>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}
