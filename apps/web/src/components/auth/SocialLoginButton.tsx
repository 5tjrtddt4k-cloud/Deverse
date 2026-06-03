import { FaGithub } from 'react-icons/fa';
import { FcGoogle } from 'react-icons/fc';

interface SocialButtonProps {
    provider: 'github' | 'google';
    onClick?: () => void;
}

/**
 * SocialLoginButton Component
 * 
 * Social authentication buttons for GitHub and Google
 * Styled to match the dark theme with proper icons
 */
export default function SocialLoginButton({ provider, onClick }: SocialButtonProps) {
    const handleLogin = () => {
        if (onClick) {
            onClick();
            return;
        }
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
        if (provider === 'github') {
            window.location.href = `${baseUrl}/api/auth/github/login/`;
        } else if (provider === 'google') {
            window.location.href = `${baseUrl}/api/auth/google/`;
        }
    };

    const config = {
        github: {
            icon: FaGithub,
            label: 'Login with Github',
            iconClass: 'text-white',
        },
        google: {
            icon: FcGoogle,
            label: 'Login with Google',
            iconClass: '',
        },
    };

    const { icon: Icon, label, iconClass } = config[provider];

    return (
        <button
            type="button"
            onClick={handleLogin}
            className="flex flex-1 items-center justify-center gap-2.5 rounded-lg border border-[#2a2a2a] bg-[#111111] py-3 text-sm font-normal text-gray-300 transition-all duration-200 hover:bg-[#1a1a1a] hover:border-[#3a3a3a]"
        >
            <Icon className={`text-lg ${iconClass}`} />
            {label}
        </button>
    );
}
