'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import {
    HomeIcon,
    MagnifyingGlassIcon,
    FolderIcon,
    FolderPlusIcon,
    ArchiveBoxIcon,
    GlobeAltIcon,
    CreditCardIcon,
    Cog6ToothIcon,
    UserIcon,
    DocumentTextIcon,
    QuestionMarkCircleIcon,
    ChatBubbleLeftRightIcon,
} from '@heroicons/react/24/solid';
import { ArrowRightOnRectangleIcon } from '@heroicons/react/24/outline';
import { useAuthContext } from '@/context/AuthContext';

interface NavItem {
    href?: string;
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    onClick?: () => void;
}

interface NavSection {
    title?: string;
    items: NavItem[];
    showDivider?: boolean;
}

export default function Sidebar() {
    const pathname = usePathname();
    const { user, logout } = useAuthContext();

    const isActive = (href?: string) => {
        if (!href) return false;
        if (href === '/dashboard') {
            return pathname === '/' || pathname === '/dashboard';
        }
        return pathname.startsWith(href);
    };

    const mainNavSections: NavSection[] = [
        {
            items: [
                { href: '/dashboard', icon: HomeIcon, label: 'Home' },
                { href: '/search', icon: MagnifyingGlassIcon, label: 'Search' },
            ],
        },
        {
            title: 'Projects',
            items: [
                { href: '/projects', icon: FolderIcon, label: 'All Projects' },
                { href: '/projects/new', icon: FolderPlusIcon, label: 'Create Project' },
                { href: '/projects/archive', icon: ArchiveBoxIcon, label: 'Archive Projects' },
            ],
            showDivider: true,
        },
        {
            items: [
                { href: '/env-variables', icon: GlobeAltIcon, label: 'Global Env Variables' },
                { href: '/billings', icon: CreditCardIcon, label: 'Billings' },
                { href: '/settings', icon: Cog6ToothIcon, label: 'Settings' },
                { href: '/profile', icon: UserIcon, label: 'My Profile' },
            ],
        },
    ];

    const bottomNavItems: NavItem[] = [
        { href: '/documentation', icon: DocumentTextIcon, label: 'Documentation' },
        { href: '/support', icon: QuestionMarkCircleIcon, label: 'Support / Help' },
        { href: '/feedback', icon: ChatBubbleLeftRightIcon, label: 'Feedback' },
    ];

    const renderNavItem = (item: NavItem) => {
        const active = isActive(item.href);
        const className = `flex items-center gap-3 px-3 py-[7px] rounded-md transition-all duration-200 ${active
            ? 'bg-[#292929] text-white'
            : 'text-[#888888] hover:bg-[#1a1a1a] hover:text-white'
            }`;

        if (item.onClick || !item.href) {
            return (
                <button
                    onClick={item.onClick}
                    className={`${className} w-full text-left`}
                >
                    <item.icon className="w-4 h-4 flex-shrink-0" />
                    <span className="text-[12px]">{item.label}</span>
                </button>
            );
        }

        return (
            <Link
                href={item.href}
                className={className}
            >
                <item.icon className="w-4 h-4 flex-shrink-0" />
                <span className="text-[12px]">{item.label}</span>
            </Link>
        );
    };

    return (
        <aside
            className="fixed left-0 top-0 h-full bg-[#131313] z-40 border-r border-[#2a2a2a]"
            style={{ width: '18%' }}
        >
            {/* Logo */}
            <div className="h-14 flex items-center px-4">
                <Link href="/" className="flex items-center">
                    <div className="w-7 h-7 rounded-md bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center flex-shrink-0">
                        <span className="text-white font-bold text-sm">D</span>
                    </div>
                </Link>
            </div>

            {/* Main Navigation */}
            <nav className="px-2 py-2 flex-1 overflow-y-auto">
                {mainNavSections.map((section, sectionIndex) => (
                    <div key={sectionIndex} className="mb-1">
                        {section.title && (
                            <div className="px-3 py-2 text-[#888888] text-[12px] font-medium">
                                {section.title}
                            </div>
                        )}
                        <div className="space-y-[2px]">
                            {section.items.map((item) => (
                                <div key={item.label}>{renderNavItem(item)}</div>
                            ))}
                        </div>
                        {section.showDivider && (
                            <hr className="my-3 border-t border-[#2a2a2a] mx-2" />
                        )}
                    </div>
                ))}
            </nav>

            {/* Bottom Section */}
            <div className="absolute bottom-0 left-0 right-0 px-2 pb-4">
                {/* Divider before bottom items */}
                <hr className="mb-3 border-t border-[#2a2a2a] mx-2" />

                {/* Bottom Nav Items */}
                <div className="space-y-[2px] mb-4">
                    {bottomNavItems.map((item) => (
                        <div key={item.label}>{renderNavItem(item)}</div>
                    ))}
                </div>

                {/* User Profile */}
                <div className="px-3 py-2 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center flex-shrink-0 overflow-hidden">
                        <span className="text-white text-xs font-medium">
                            {user?.full_name ? user.full_name.substring(0, 2).toUpperCase() : 'U'}
                        </span>
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="text-white text-[12px] font-medium truncate">{user?.full_name || 'Guest'}</div>
                        <div className="text-[#888888] text-[10px] truncate">{user?.email || 'Not logged in'}</div>
                    </div>
                    <button
                        onClick={() => logout()}
                        className="p-1.5 text-[#888888] hover:text-white hover:bg-[#2a2a2a] rounded-md transition-colors"
                        title="Logout"
                    >
                        <ArrowRightOnRectangleIcon className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </aside>
    );
}
