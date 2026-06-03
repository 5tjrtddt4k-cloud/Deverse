'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { observer } from 'mobx-react-lite';
import { useProjectStore } from '@/stores';
import { useEditorEngine } from '@/stores';

// Step label map for friendlier UI text
const STEP_LABELS: Record<string, string> = {
    'Waking up...': 'Waking up your workspace...',
    cloning_repos: 'Syncing your code...',
    creating_containers: 'Spinning up containers...',
    installing_dependencies: 'Installing dependencies...',
    starting_services: 'Starting dev servers...',
    ready: 'Almost there...',
};

function friendlyStep(raw: string): string {
    return STEP_LABELS[raw] || raw || 'Starting up...';
}

// ─── Animated sleep rings ────────────────────────────────────────────────────
function SleepIcon() {
    return (
        <div className="relative flex items-center justify-center w-20 h-20 mx-auto mb-8">
            {/* Outer pulsing ring */}
            <div
                className="absolute inset-0 rounded-full"
                style={{
                    border: '1px solid rgba(99,102,241,0.25)',
                    animation: 'sleepRing 2.8s ease-in-out infinite',
                }}
            />
            {/* Mid ring */}
            <div
                className="absolute inset-2 rounded-full"
                style={{
                    border: '1px solid rgba(99,102,241,0.35)',
                    animation: 'sleepRing 2.8s ease-in-out infinite 0.3s',
                }}
            />
            {/* Inner ring */}
            <div
                className="absolute inset-4 rounded-full"
                style={{
                    border: '1px solid rgba(99,102,241,0.5)',
                    animation: 'sleepRing 2.8s ease-in-out infinite 0.6s',
                }}
            />
            {/* Icon core */}
            <div
                className="relative z-10 w-10 h-10 rounded-full flex items-center justify-center"
                style={{
                    background: 'linear-gradient(135deg, rgba(99,102,241,0.2) 0%, rgba(139,92,246,0.15) 100%)',
                    border: '1px solid rgba(99,102,241,0.4)',
                    boxShadow: '0 0 20px rgba(99,102,241,0.2), inset 0 1px 0 rgba(255,255,255,0.05)',
                }}
            >
                {/* Moon / sleep symbol */}
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style={{ color: 'rgba(165,180,252,0.9)' }}>
                    <path
                        d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </svg>
            </div>

            {/* Floating z's */}
            <span style={{ position: 'absolute', top: 2, right: 0, fontSize: 10, color: 'rgba(165,180,252,0.5)', animation: 'floatZ1 3s ease-in-out infinite', fontWeight: 300, letterSpacing: 1 }}>z</span>
            <span style={{ position: 'absolute', top: -6, right: 8, fontSize: 13, color: 'rgba(165,180,252,0.35)', animation: 'floatZ2 3s ease-in-out infinite 0.8s', fontWeight: 300 }}>z</span>
            <span style={{ position: 'absolute', top: -14, right: 2, fontSize: 16, color: 'rgba(165,180,252,0.2)', animation: 'floatZ3 3s ease-in-out infinite 1.6s', fontWeight: 300 }}>z</span>
        </div>
    );
}

// ─── Progress bar ─────────────────────────────────────────────────────────────
function WakeProgress({ step, progress }: { step: string; progress: number }) {
    return (
        <div className="w-full max-w-[280px] mx-auto mt-6">
            {/* Step text */}
            <div className="flex items-center justify-between mb-2">
                <span style={{ fontSize: 11, color: 'rgba(148,163,184,0.8)', letterSpacing: '0.04em' }}>
                    {friendlyStep(step)}
                </span>
                <span style={{ fontSize: 11, color: 'rgba(99,102,241,0.8)', fontVariantNumeric: 'tabular-nums' }}>
                    {progress}%
                </span>
            </div>
            {/* Track */}
            <div
                className="w-full rounded-full overflow-hidden"
                style={{ height: 3, background: 'rgba(255,255,255,0.06)' }}
            >
                <div
                    className="h-full rounded-full"
                    style={{
                        width: `${Math.max(progress, 4)}%`,
                        background: 'linear-gradient(90deg, #6366f1 0%, #8b5cf6 100%)',
                        boxShadow: '0 0 8px rgba(99,102,241,0.6)',
                        transition: 'width 0.6s cubic-bezier(0.4,0,0.2,1)',
                    }}
                />
            </div>

            {/* Animated dots under bar */}
            <div className="flex items-center gap-1 mt-3 justify-center">
                {[0, 1, 2].map(i => (
                    <div
                        key={i}
                        className="rounded-full"
                        style={{
                            width: 4,
                            height: 4,
                            background: 'rgba(99,102,241,0.6)',
                            animation: `wakeBounceDot 1.2s ease-in-out infinite`,
                            animationDelay: `${i * 0.18}s`,
                        }}
                    />
                ))}
            </div>
        </div>
    );
}

// ─── Main overlay ─────────────────────────────────────────────────────────────
export const ProjectSleepOverlay = observer(function ProjectSleepOverlay() {
    const projectStore = useProjectStore();
    const { frameManager } = useEditorEngine();
    const project = projectStore.project;

    const [wakeState, setWakeState] = useState<'idle' | 'waking' | 'failed'>('idle');
    const [errorMsg, setErrorMsg] = useState('');
    const [liveStep, setLiveStep] = useState('');
    const [liveProgress, setLiveProgress] = useState(0);
    const isWakingRef = useRef(false);
    const connectionTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    // Reset wake state if project status changes externally
    useEffect(() => {
        if (project?.status === 'ready' && !projectStore.isContainerDown) {
            setWakeState('idle');
        }
    }, [project?.status, projectStore.isContainerDown]);

    // When any frame successfully connects after a wake, clear the container-down flag.
    // MobX observer re-renders this component whenever frame.isConnected changes,
    // so this effect naturally fires at the right moment.
    const anyFrameConnected = Array.from(frameManager.frames.values()).some(f => f.isConnected);
    useEffect(() => {
        if (projectStore.isContainerDown && anyFrameConnected) {
            // Frame connected — cancel the stuck-overlay timeout and clear container-down
            if (connectionTimeoutRef.current) {
                clearTimeout(connectionTimeoutRef.current);
                connectionTimeoutRef.current = null;
            }
            projectStore.clearContainerDown();
        }
    }, [anyFrameConnected, projectStore]);

    const handleWake = useCallback(async () => {
        if (!project?.id || isWakingRef.current) return;
        isWakingRef.current = true;

        setWakeState('waking');
        setErrorMsg('');
        setLiveStep('Waking up...');
        setLiveProgress(0);

        try {
            await projectStore.wakeProject(project.id);
            await projectStore.pollUntilReady(project.id, (step, progress) => {
                setLiveStep(step);
                setLiveProgress(progress);
            });
            // Container is ready — trigger frame reconnect.
            // clearContainerDown() is NOT called here. Instead, it is called by the
            // useEffect above when the frame actually becomes connected (isConnected=true).
            // This prevents a race where the overlay disappears before the first
            // successful probe, which would let Frame.tsx re-trigger markContainerDown().
            for (const frameId of frameManager.frames.keys()) {
                frameManager.retryFrame(frameId);
            }
            // Show "Almost there..." while frame connects; overlay hides itself
            // automatically via the anyFrameConnected effect above.
            setLiveStep('ready');
            setLiveProgress(100);
            isWakingRef.current = false;

            // Safety timeout: if the frame doesn't connect within 45s, show an
            // actionable error instead of leaving the user permanently stuck on
            // "Almost there...". This covers two failure modes:
            //   1. frameManager.frames was empty — retryFrame loop did nothing
            //   2. CONNECTION_FAILED after wake — probe timed out, isConnected never set
            if (connectionTimeoutRef.current) clearTimeout(connectionTimeoutRef.current);
            connectionTimeoutRef.current = setTimeout(() => {
                // Only fire if we're still waiting (overlay hasn't dismissed)
                if (isWakingRef.current === false && projectStore.isContainerDown) {
                    setWakeState('failed');
                    setErrorMsg('Dev server is taking too long to respond. Try again or refresh the page.');
                }
            }, 45_000);
        } catch (err: any) {
            isWakingRef.current = false;
            setWakeState('failed');
            setErrorMsg(err?.message || 'Failed to wake the project. Please try again.');
        }
    }, [project?.id, projectStore, frameManager]);

    // Show overlay when: DB says stopped/failed OR container is unreachable (CONNECTION_FAILED)
    const isDbStopped = project?.status === 'stopped' || project?.status === 'failed';
    // Never show the sleep overlay while the project is still initializing — CONNECTION_FAILED
    // during this window is just Next.js still compiling, not a real container-down event.
    const isInitializing = project?.status != null && !['ready', 'stopped', 'failed'].includes(project.status);
    const isVisible = wakeState !== 'idle' || ((isDbStopped || projectStore.isContainerDown) && !isInitializing);

    if (!project || !isVisible) {
        return null;
    }

    // For container-down case, treat it like stopped
    const isFailed = project.status === 'failed' && !projectStore.isContainerDown;

    return (
        <>
            {/* Keyframe styles */}
            <style>{`
                @keyframes sleepRing {
                    0%, 100% { opacity: 0.4; transform: scale(1); }
                    50% { opacity: 1; transform: scale(1.05); }
                }
                @keyframes floatZ1 {
                    0%, 100% { transform: translate(0, 0); opacity: 0.5; }
                    50% { transform: translate(3px, -6px); opacity: 0.9; }
                }
                @keyframes floatZ2 {
                    0%, 100% { transform: translate(0, 0); opacity: 0.3; }
                    50% { transform: translate(4px, -8px); opacity: 0.6; }
                }
                @keyframes floatZ3 {
                    0%, 100% { transform: translate(0, 0); opacity: 0.15; }
                    50% { transform: translate(5px, -10px); opacity: 0.35; }
                }
                @keyframes wakeBounceDot {
                    0%, 80%, 100% { transform: scaleY(1); opacity: 0.5; }
                    40% { transform: scaleY(1.8); opacity: 1; }
                }
                @keyframes overlayFadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
                @keyframes cardSlideUp {
                    from { opacity: 0; transform: translateY(16px) scale(0.98); }
                    to { opacity: 1; transform: translateY(0) scale(1); }
                }
                @keyframes wakeButtonPulse {
                    0%, 100% { box-shadow: 0 0 0 0 rgba(99,102,241,0.4); }
                    50% { box-shadow: 0 0 0 8px rgba(99,102,241,0); }
                }
            `}</style>

            {/* Backdrop */}
            <div
                className="absolute inset-0 z-50 flex items-center justify-center"
                style={{
                    background: 'rgba(7, 7, 12, 0.88)',
                    backdropFilter: 'blur(12px)',
                    WebkitBackdropFilter: 'blur(12px)',
                    animation: 'overlayFadeIn 0.3s ease-out',
                }}
            >
                {/* Ambient glow behind card */}
                <div
                    className="absolute rounded-full pointer-events-none"
                    style={{
                        width: 320,
                        height: 320,
                        background: isFailed
                            ? 'radial-gradient(circle, rgba(239,68,68,0.06) 0%, transparent 70%)'
                            : 'radial-gradient(circle, rgba(99,102,241,0.08) 0%, transparent 70%)',
                        filter: 'blur(40px)',
                    }}
                />

                {/* Card */}
                <div
                    className="relative flex flex-col items-center text-center"
                    style={{
                        width: 340,
                        padding: '36px 32px 32px',
                        background: 'linear-gradient(160deg, rgba(18,18,28,0.95) 0%, rgba(12,12,20,0.98) 100%)',
                        border: `1px solid ${isFailed ? 'rgba(239,68,68,0.2)' : 'rgba(99,102,241,0.18)'}`,
                        borderRadius: 16,
                        boxShadow: '0 32px 64px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.03)',
                        animation: 'cardSlideUp 0.35s cubic-bezier(0.34,1.56,0.64,1) both',
                    }}
                >
                    {/* Top accent line */}
                    <div
                        className="absolute top-0 left-8 right-8 h-px"
                        style={{
                            background: isFailed
                                ? 'linear-gradient(90deg, transparent, rgba(239,68,68,0.4), transparent)'
                                : 'linear-gradient(90deg, transparent, rgba(99,102,241,0.4), transparent)',
                        }}
                    />

                    {wakeState === 'waking' ? (
                        /* ── Waking state ── */
                        <>
                            {/* Spinner */}
                            <div className="relative w-20 h-20 mx-auto mb-8 flex items-center justify-center">
                                <div
                                    className="absolute inset-0 rounded-full"
                                    style={{
                                        border: '1px solid rgba(99,102,241,0.15)',
                                        borderTopColor: 'rgba(99,102,241,0.7)',
                                        animation: 'spin 1.4s linear infinite',
                                    }}
                                />
                                <div
                                    className="absolute inset-3 rounded-full"
                                    style={{
                                        border: '1px solid rgba(139,92,246,0.1)',
                                        borderTopColor: 'rgba(139,92,246,0.5)',
                                        animation: 'spin 2.1s linear infinite reverse',
                                    }}
                                />
                                <div
                                    className="w-8 h-8 rounded-full flex items-center justify-center"
                                    style={{
                                        background: 'rgba(99,102,241,0.12)',
                                        border: '1px solid rgba(99,102,241,0.3)',
                                    }}
                                >
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{ color: 'rgba(165,180,252,0.9)' }}>
                                        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                </div>
                            </div>
                            <h3 style={{ fontSize: 15, fontWeight: 500, color: 'rgba(226,232,240,0.9)', letterSpacing: '-0.01em', marginBottom: 4 }}>
                                Waking up
                            </h3>
                            <p style={{ fontSize: 12, color: 'rgba(100,116,139,0.8)', lineHeight: 1.5 }}>
                                Your workspace is coming back online
                            </p>
                            <WakeProgress step={liveStep} progress={liveProgress} />
                        </>
                    ) : wakeState === 'failed' ? (
                        /* ── Wake failed state ── */
                        <>
                            <div
                                className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-6"
                                style={{
                                    background: 'rgba(239,68,68,0.12)',
                                    border: '1px solid rgba(239,68,68,0.3)',
                                }}
                            >
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" style={{ color: 'rgba(252,165,165,0.9)' }}>
                                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" />
                                    <line x1="12" y1="8" x2="12" y2="12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                                    <circle cx="12" cy="16" r="0.5" fill="currentColor" stroke="currentColor" strokeWidth="1" />
                                </svg>
                            </div>
                            <h3 style={{ fontSize: 15, fontWeight: 500, color: 'rgba(226,232,240,0.9)', letterSpacing: '-0.01em', marginBottom: 4 }}>
                                Failed to wake
                            </h3>
                            <p style={{ fontSize: 12, color: 'rgba(100,116,139,0.8)', lineHeight: 1.5, marginBottom: 20 }}>
                                {errorMsg}
                            </p>
                            <button
                                onClick={handleWake}
                                style={{
                                    padding: '9px 24px',
                                    borderRadius: 8,
                                    fontSize: 13,
                                    fontWeight: 500,
                                    color: 'rgba(252,165,165,0.95)',
                                    background: 'rgba(239,68,68,0.12)',
                                    border: '1px solid rgba(239,68,68,0.3)',
                                    cursor: 'pointer',
                                    transition: 'all 0.15s',
                                    letterSpacing: '0.01em',
                                }}
                                onMouseEnter={e => {
                                    (e.currentTarget as HTMLButtonElement).style.background = 'rgba(239,68,68,0.2)';
                                    (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(239,68,68,0.5)';
                                }}
                                onMouseLeave={e => {
                                    (e.currentTarget as HTMLButtonElement).style.background = 'rgba(239,68,68,0.12)';
                                    (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(239,68,68,0.3)';
                                }}
                            >
                                Try again
                            </button>
                        </>
                    ) : (
                        /* ── Idle / sleep state ── */
                        <>
                            <SleepIcon />
                            <h3 style={{ fontSize: 15, fontWeight: 500, color: 'rgba(226,232,240,0.9)', letterSpacing: '-0.01em', marginBottom: 6 }}>
                                {isFailed ? 'Workspace stopped' : 'Workspace is sleeping'}
                            </h3>
                            <p style={{ fontSize: 12, color: 'rgba(100,116,139,0.8)', lineHeight: 1.6, marginBottom: 24, maxWidth: 240 }}>
                                {isFailed
                                    ? (project.error_message || 'The workspace encountered an issue and was stopped.')
                                    : projectStore.isContainerDown
                                        ? 'The dev server is unreachable. Wake it up to reconnect.'
                                        : 'Paused after inactivity. Wake it up to keep building.'
                                }
                            </p>

                            {/* Wake button */}
                            <button
                                onClick={handleWake}
                                style={{
                                    position: 'relative',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 8,
                                    padding: '10px 24px',
                                    borderRadius: 8,
                                    fontSize: 13,
                                    fontWeight: 500,
                                    color: 'rgba(224,231,255,0.95)',
                                    background: 'linear-gradient(135deg, rgba(99,102,241,0.85) 0%, rgba(139,92,246,0.75) 100%)',
                                    border: '1px solid rgba(99,102,241,0.5)',
                                    cursor: 'pointer',
                                    transition: 'all 0.18s cubic-bezier(0.4,0,0.2,1)',
                                    boxShadow: '0 4px 16px rgba(99,102,241,0.25)',
                                    animation: 'wakeButtonPulse 2.5s ease-in-out 1s infinite',
                                    letterSpacing: '0.01em',
                                }}
                                onMouseEnter={e => {
                                    const btn = e.currentTarget as HTMLButtonElement;
                                    btn.style.background = 'linear-gradient(135deg, rgba(99,102,241,1) 0%, rgba(139,92,246,0.9) 100%)';
                                    btn.style.boxShadow = '0 6px 24px rgba(99,102,241,0.4)';
                                    btn.style.transform = 'translateY(-1px)';
                                    btn.style.animation = 'none';
                                }}
                                onMouseLeave={e => {
                                    const btn = e.currentTarget as HTMLButtonElement;
                                    btn.style.background = 'linear-gradient(135deg, rgba(99,102,241,0.85) 0%, rgba(139,92,246,0.75) 100%)';
                                    btn.style.boxShadow = '0 4px 16px rgba(99,102,241,0.25)';
                                    btn.style.transform = 'translateY(0)';
                                    btn.style.animation = 'wakeButtonPulse 2.5s ease-in-out 1s infinite';
                                }}
                            >
                                {/* Play icon */}
                                <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" style={{ opacity: 0.9 }}>
                                    <path d="M2.5 1.5l7 4.5-7 4.5V1.5z" />
                                </svg>
                                Wake up workspace
                            </button>

                            {/* Subtle hint */}
                            <p style={{ fontSize: 10, color: 'rgba(71,85,105,0.8)', marginTop: 14, letterSpacing: '0.03em' }}>
                                Usually takes 30–60 seconds
                            </p>
                        </>
                    )}
                </div>
            </div>
        </>
    );
});

export default ProjectSleepOverlay;
