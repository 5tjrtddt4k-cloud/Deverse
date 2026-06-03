import Link from 'next/link';

/**
 * AlphaBadge Component
 * 
 * A pill-shaped badge indicating alpha version status
 * Used at the top of authentication pages
 */
export default function AlphaBadge() {
    return (
        <div className="inline-flex items-center rounded-full border border-[#2a2a2a] bg-[#111111] px-1 py-1 text-xs text-gray-400">
            <span className="mr-2 rounded-full bg-[#5b6ef5] px-2.5 py-0.5 text-[11px] font-medium text-white">
                Alpha
            </span>
            <span className="pr-2 text-[12px] text-gray-400">v1.0 Alpha access available</span>
        </div>
    );
}
