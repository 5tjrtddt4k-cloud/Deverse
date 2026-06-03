'use client';

import { useEffect, useRef, useId } from 'react';
import { observer } from 'mobx-react-lite';
import { useEditorEngine, useProjectStore } from '@/stores';
import { PreviewUnavailable } from './PreviewUnavailable';

interface FrameProps {
    projectUrl: string;
    frameId?: string;
    className?: string;
    style?: React.CSSProperties;
    onLoad?: () => void;
    sandbox?: string;
}

// Export the interface for use in index.ts
export type { FrameProps };

// FrameHandle for imperative access (not currently used but declared for compatibility)
export interface FrameHandle {
    reload: () => void;
    getIframe: () => HTMLIFrameElement | null;
}

export const Frame = observer(({
    projectUrl,
    frameId: propFrameId,
    className = '',
    style,
    onLoad,
    sandbox = 'allow-scripts allow-same-origin allow-forms'
}: FrameProps) => {
    const { frameManager } = useEditorEngine();
    const projectStore = useProjectStore();
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const generatedId = useId();
    const frameId = propFrameId || generatedId;

    // Get frame state
    const frame = frameManager.frames.get(frameId);

    // Register frame with manager
    useEffect(() => {
        frameManager.registerFrame(frameId, projectUrl);
        return () => frameManager.removeFrame(frameId);
    }, [frameManager, frameId, projectUrl]);

    // When connection fails after all retries → container is likely down.
    // Only mark down, never clear — clearContainerDown() is called explicitly
    // by ProjectSleepOverlay after a successful wake, not reactively here.
    useEffect(() => {
        if (frame?.isPreviewUnavailable && frame.previewError?.type === 'CONNECTION_FAILED') {
            projectStore.markContainerDown();
        }
    }, [frame?.isPreviewUnavailable, frame?.previewError?.type, projectStore]);

    // Handle iframe load — uses debounced requestConnect to handle rapid HMR reloads
    const handleLoad = () => {
        if (iframeRef.current) {
            frameManager.setFrameIframe(frameId, iframeRef.current);
            frameManager.requestConnect(frameId);
            onLoad?.();
        }
    };

    // Handle retry from PreviewUnavailable
    const handleRetry = () => {
        frameManager.retryFrame(frameId);
    };

    // If preview is unavailable and it's a connection failure, sleep overlay handles it
    if (frame?.isPreviewUnavailable && frame.previewError?.type === 'CONNECTION_FAILED') {
        return <div className={className} style={style} />;
    }

    // If preview is unavailable for other reasons (build error etc.), show error UI
    if (frame?.isPreviewUnavailable) {
        return (
            <div className={className} style={style}>
                <PreviewUnavailable
                    error={frame.previewError}
                    onRetry={handleRetry}
                    previewUrl={projectUrl}
                />
            </div>
        );
    }

    return (
        <iframe
            ref={iframeRef}
            src={projectUrl}
            onLoad={handleLoad}
            className={className}
            style={style}
            sandbox={sandbox}
            title={`Frame ${frameId}`}
        />
    );
});

export default Frame;

