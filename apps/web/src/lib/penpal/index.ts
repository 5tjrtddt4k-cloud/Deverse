/**
 * Penpal Connection Module
 *
 * Re-exports Penpal parent connection utilities for the DEVERSE editor.
 * Prefer using FrameConnection class directly for new code.
 */

export {
    // New instance-based API
    FrameConnection,
    type ConnectionContext,

    // Deprecated function-based API (backward compat)
    connectToFrame,
    disconnectFrame,
    getConnectionContext,
    getChildMethods,
    isConnected,
} from './connection';
