'use client';

/**
 * Loading State Components
 * 
 * Provides visual feedback throughout the editor:
 * - PropertiesSkeleton: Skeleton loader for properties panel
 * - CanvasConnectingOverlay: Shows while Penpal connects to frame
 * - WriteProgressBar: Thin progress bar during file writes
 * - ReconnectionOverlay: Full-screen overlay when WebSocket disconnects
 */

import { observer } from 'mobx-react-lite';
import { useEditorEngine } from '@/stores';

// ============================================================================
// Skeleton Components
// ============================================================================

/**
 * Skeleton loader for the Properties Panel.
 * Shows animated placeholders while styles are loading.
 */
export function PropertiesSkeleton() {
    return (
        <div className="flex flex-col h-full">
            {/* Header */}
            <div className="px-4 py-3 border-b border-[#2a2a2a]">
                <div className="bg-[#2a2a2a] h-4 w-20 rounded animate-pulse" />
                <div className="bg-[#222] h-3 w-32 rounded mt-1.5 animate-pulse" />
            </div>

            {/* Skeleton sections */}
            <div className="p-4 space-y-5">
                {/* Section 1 */}
                <div>
                    <div className="bg-[#222] h-3 w-12 rounded mb-3 animate-pulse" />
                    <div className="space-y-2">
                        <div className="flex items-center gap-2">
                            <div className="bg-[#222] h-3 w-14 rounded animate-pulse" />
                            <div className="bg-[#1a1a1a] h-7 flex-1 rounded animate-pulse" />
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="bg-[#222] h-3 w-14 rounded animate-pulse" />
                            <div className="bg-[#1a1a1a] h-7 flex-1 rounded animate-pulse" />
                        </div>
                    </div>
                </div>

                {/* Section 2 */}
                <div>
                    <div className="bg-[#222] h-3 w-16 rounded mb-3 animate-pulse" />
                    <div className="space-y-2">
                        <div className="flex items-center gap-2">
                            <div className="bg-[#222] h-3 w-14 rounded animate-pulse" />
                            <div className="bg-[#1a1a1a] h-7 flex-1 rounded animate-pulse" />
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="bg-[#222] h-3 w-14 rounded animate-pulse" />
                            <div className="bg-[#1a1a1a] h-7 flex-1 rounded animate-pulse" />
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="bg-[#222] h-3 w-14 rounded animate-pulse" />
                            <div className="bg-[#1a1a1a] h-7 flex-1 rounded animate-pulse" />
                        </div>
                    </div>
                </div>

                {/* Section 3 */}
                <div>
                    <div className="bg-[#222] h-3 w-20 rounded mb-3 animate-pulse" />
                    <div className="space-y-2">
                        <div className="flex items-center gap-2">
                            <div className="bg-[#222] h-3 w-14 rounded animate-pulse" />
                            <div className="bg-[#1a1a1a] h-7 flex-1 rounded animate-pulse" />
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="bg-[#222] h-3 w-14 rounded animate-pulse" />
                            <div className="bg-[#1a1a1a] h-7 flex-1 rounded animate-pulse" />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// Canvas Overlays
// ============================================================================

/**
 * Overlay shown while connecting to the preview iframe.
 * Observes frameManager.activeFrame.isLoading.
 */
export const CanvasConnectingOverlay = observer(() => {
    const { frameManager } = useEditorEngine();
    const activeFrame = frameManager.activeFrame;

    // Only show when frame is loading and not yet connected
    if (!activeFrame || !activeFrame.isLoading || activeFrame.isConnected) {
        return null;
    }

    return (
        <div className="absolute inset-0 bg-[#0a0a0a]/80 backdrop-blur-sm flex flex-col items-center justify-center z-40 pointer-events-none">
            <div className="relative">
                {/* Spinner */}
                <div className="w-12 h-12 border-3 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
                {/* Inner glow */}
                <div className="absolute inset-0 rounded-full bg-blue-500/10 animate-pulse" />
            </div>
            <span className="text-gray-300 text-sm mt-4">Connecting to preview...</span>
            <span className="text-gray-500 text-xs mt-1">Establishing Penpal connection</span>
        </div>
    );
});

/**
 * Progress bar shown during file write operations.
 * Observes actionManager.hasPendingAction.
 */
export const WriteProgressBar = observer(() => {
    const { actionManager } = useEditorEngine();

    if (!actionManager.hasPendingAction) {
        return null;
    }

    return (
        <div className="absolute top-0 left-0 right-0 h-0.5 z-50 overflow-hidden">
            <div
                className="h-full bg-gradient-to-r from-blue-500 via-blue-400 to-blue-500 animate-progress-slide"
                style={{
                    width: '100%',
                    backgroundSize: '200% 100%',
                    animation: 'progressSlide 1.5s ease-in-out infinite',
                }}
            />
            <style jsx>{`
                @keyframes progressSlide {
                    0% { background-position: 200% 0; }
                    100% { background-position: -200% 0; }
                }
            `}</style>
        </div>
    );
});

/**
 * Full-screen overlay when WebSocket connection is lost.
 * Shows reconnecting spinner or error with retry button.
 * Observes sandboxManager.status.
 */
export const ReconnectionOverlay = observer(() => {
    const { sandboxManager } = useEditorEngine();
    const { status, projectId } = sandboxManager;

    // Only show for disconnection states (not initial disconnected)
    if (status === 'connected' || status === 'disconnected') {
        return null;
    }

    const handleRetry = () => {
        if (projectId) {
            sandboxManager.connect(projectId);
        }
    };

    return (
        <div className="absolute inset-0 bg-[#0a0a0a]/95 backdrop-blur-sm flex flex-col items-center justify-center z-50">
            {status === 'connecting' ? (
                <>
                    {/* Reconnecting state */}
                    <div className="relative mb-4">
                        <div className="w-14 h-14 border-3 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
                    </div>
                    <span className="text-white text-lg font-medium">Reconnecting...</span>
                    <span className="text-gray-400 text-sm mt-2 max-w-xs text-center">
                        Connection lost. Attempting to reconnect to the development server.
                    </span>
                    <div className="flex items-center gap-1.5 mt-4">
                        <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                        <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                        <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                    </div>
                </>
            ) : (
                <>
                    {/* Error state */}
                    <div className="w-14 h-14 bg-red-500/20 rounded-full flex items-center justify-center mb-4">
                        <svg className="w-7 h-7 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                    </div>
                    <span className="text-white text-lg font-medium">Connection Error</span>
                    <span className="text-gray-400 text-sm mt-2 max-w-xs text-center">
                        Unable to connect to the development server. Please check your network connection.
                    </span>
                    <button
                        onClick={handleRetry}
                        className="mt-6 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                    >
                        Retry Connection
                    </button>
                </>
            )}
        </div>
    );
});

// ============================================================================
// Inline Loaders
// ============================================================================

/**
 * Small inline spinner for buttons and actions.
 */
export function InlineSpinner({ size = 16, className = '' }: { size?: number; className?: string }) {
    return (
        <div
            className={`border-2 border-current border-t-transparent rounded-full animate-spin ${className}`}
            style={{ width: size, height: size }}
        />
    );
}

/**
 * Loading dots animation.
 */
export function LoadingDots({ className = '' }: { className?: string }) {
    return (
        <div className={`flex items-center gap-1 ${className}`}>
            <div className="w-1.5 h-1.5 bg-current rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
            <div className="w-1.5 h-1.5 bg-current rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
            <div className="w-1.5 h-1.5 bg-current rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
    );
}

export default {
    PropertiesSkeleton,
    CanvasConnectingOverlay,
    WriteProgressBar,
    ReconnectionOverlay,
    InlineSpinner,
    LoadingDots,
};
