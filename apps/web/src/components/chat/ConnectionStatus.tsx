import { cn } from '@/lib/utils';

interface ConnectionStatusProps {
    connected: boolean;
    isConnecting?: boolean;
}

export function ConnectionStatus({ connected, isConnecting }: ConnectionStatusProps) {
    if (connected) {
        return (
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[10px] text-emerald-400">
                <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span className="font-medium">Live</span>
            </div>
        );
    }

    return (
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-zinc-800 border border-zinc-700 text-[10px] text-zinc-400">
            <div className={cn("h-2 w-2 rounded-full", isConnecting ? "bg-yellow-500 animate-pulse" : "bg-red-500")} />
            <span>{isConnecting ? 'Connecting...' : 'Offline'}</span>
        </div>
    );
}
