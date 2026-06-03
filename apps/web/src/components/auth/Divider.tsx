/**
 * Divider Component
 * 
 * A horizontal divider with centered text label
 * Used between social login buttons and form inputs
 */
interface DividerProps {
    label?: string;
}

export default function Divider({ label = 'OR' }: DividerProps) {
    return (
        <div className="relative my-8">
            <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#2a2a2a]" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-[#0a0a0a] px-4 text-gray-500">{label}</span>
            </div>
        </div>
    );
}
