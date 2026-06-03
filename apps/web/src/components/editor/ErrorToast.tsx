'use client';

/**
 * ErrorToast - Toast notification component for displaying errors
 *
 * Observes ErrorManager and renders toast notifications for active errors.
 * Shows max 3 errors at a time, with severity-based styling.
 *
 * @see execution_table.md Task P.3
 */

import { observer } from 'mobx-react-lite';
import { useEditorEngine } from '@/stores';
import { X, AlertCircle, AlertTriangle, Info, XCircle } from 'lucide-react';

// ============================================================================
// Severity Configuration
// ============================================================================

const severityConfig = {
    info: {
        icon: Info,
        bg: 'bg-blue-500/10',
        border: 'border-blue-500/50',
        text: 'text-blue-400',
        iconColor: 'text-blue-400',
    },
    warning: {
        icon: AlertTriangle,
        bg: 'bg-yellow-500/10',
        border: 'border-yellow-500/50',
        text: 'text-yellow-400',
        iconColor: 'text-yellow-400',
    },
    error: {
        icon: AlertCircle,
        bg: 'bg-red-500/10',
        border: 'border-red-500/50',
        text: 'text-red-400',
        iconColor: 'text-red-400',
    },
    critical: {
        icon: XCircle,
        bg: 'bg-red-600/20',
        border: 'border-red-600',
        text: 'text-red-500',
        iconColor: 'text-red-500',
    },
} as const;

/** Maximum number of toasts to display at once */
const MAX_VISIBLE_TOASTS = 3;

// ============================================================================
// Component
// ============================================================================

/**
 * Toast notification container for displaying editor errors
 *
 * Positioned at bottom-right corner, shows severity-colored cards
 * with dismiss buttons.
 */
export const ErrorToast = observer(function ErrorToast() {
    const engine = useEditorEngine();

    // Guard against engine not being ready
    if (!engine?.errorManager) {
        return null;
    }

    const { errorManager } = engine;
    const errors = errorManager.activeErrors.slice(0, MAX_VISIBLE_TOASTS);

    if (errors.length === 0) {
        return null;
    }

    return (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-auto">
            {errors.map((error) => {
                const config = severityConfig[error.severity];
                const Icon = config.icon;

                return (
                    <div
                        key={error.id}
                        className={`
                            ${config.bg} ${config.border}
                            border rounded-lg p-3 shadow-lg
                            backdrop-blur-sm
                            animate-in slide-in-from-right-5 fade-in duration-200
                        `}
                        role="alert"
                        aria-live={error.severity === 'critical' ? 'assertive' : 'polite'}
                    >
                        <div className="flex items-start gap-2">
                            <Icon
                                className={`w-5 h-5 ${config.iconColor} flex-shrink-0 mt-0.5`}
                                aria-hidden="true"
                            />
                            <div className="flex-1 min-w-0">
                                {error.context && (
                                    <p className="text-xs text-gray-500 mb-1 font-medium">
                                        {error.context}
                                    </p>
                                )}
                                <p className={`text-sm ${config.text} break-words`}>
                                    {error.message}
                                </p>
                                <p className="text-xs text-gray-600 mt-1">
                                    {formatTimestamp(error.timestamp)}
                                </p>
                            </div>
                            <button
                                onClick={() => errorManager.dismiss(error.id)}
                                className="text-gray-400 hover:text-gray-200 transition-colors p-1 -m-1"
                                aria-label="Dismiss notification"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                );
            })}

            {/* Show count of hidden errors if more than max visible */}
            {errorManager.activeErrors.length > MAX_VISIBLE_TOASTS && (
                <div className="text-xs text-gray-500 text-right pr-2">
                    +{errorManager.activeErrors.length - MAX_VISIBLE_TOASTS} more
                </div>
            )}
        </div>
    );
});

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Format timestamp for display
 */
function formatTimestamp(date: Date): string {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffSeconds = Math.floor(diffMs / 1000);

    if (diffSeconds < 5) {
        return 'just now';
    } else if (diffSeconds < 60) {
        return `${diffSeconds}s ago`;
    } else if (diffSeconds < 3600) {
        const minutes = Math.floor(diffSeconds / 60);
        return `${minutes}m ago`;
    } else {
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
}

/**
 * Dismiss all errors button component
 * Use this in a toolbar or header if needed
 */
export const DismissAllErrorsButton = observer(function DismissAllErrorsButton() {
    const engine = useEditorEngine();

    if (!engine?.errorManager?.hasActiveNotifications) {
        return null;
    }

    return (
        <button
            onClick={() => engine.errorManager.dismissAll()}
            className="text-xs text-gray-400 hover:text-gray-200 transition-colors"
        >
            Clear all notifications
        </button>
    );
});
