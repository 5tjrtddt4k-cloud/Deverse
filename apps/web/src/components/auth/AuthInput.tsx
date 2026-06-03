import { InputHTMLAttributes, forwardRef } from 'react';

interface AuthInputProps extends InputHTMLAttributes<HTMLInputElement> {
    label: string;
    rightLabel?: React.ReactNode;
}

/**
 * AuthInput Component
 * 
 * Styled input field for authentication forms
 * Supports label and optional right-aligned action (like "Forgot password?")
 */
const AuthInput = forwardRef<HTMLInputElement, AuthInputProps>(
    ({ label, rightLabel, className = '', ...props }, ref) => {
        return (
            <div className="space-y-2">
                <div className="flex items-center justify-between">
                    <label
                        htmlFor={props.id || props.name}
                        className="text-sm text-gray-400"
                    >
                        {label}
                    </label>
                    {rightLabel && rightLabel}
                </div>
                <input
                    ref={ref}
                    {...props}
                    className={`w-full rounded-lg border border-[#2a2a2a] bg-[#0a0a0a] px-4 py-3 text-sm text-white outline-none transition-all duration-200 placeholder-gray-600 focus:border-[#5b6ef5] focus:ring-1 focus:ring-[#5b6ef5] ${className}`}
                />
            </div>
        );
    }
);

AuthInput.displayName = 'AuthInput';

export default AuthInput;
