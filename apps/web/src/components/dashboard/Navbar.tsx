'use client';

import { FaSearch, FaBell, FaUser } from 'react-icons/fa';

interface DashboardNavbarProps {
    sidebarCollapsed: boolean;
}

export default function DashboardNavbar({ sidebarCollapsed }: DashboardNavbarProps) {
    return (
        <header
            className={`fixed top-0 right-0 h-16 bg-[#0a0a0a]/80 backdrop-blur-xl border-b border-gray-800/50 z-30 transition-all duration-300 ${sidebarCollapsed ? 'left-16' : 'left-64'
                }`}
        >
            <div className="h-full flex items-center justify-between px-6">
                {/* Search */}
                <div className="flex-1 max-w-xl">
                    <div className="relative">
                        <FaSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" />
                        <input
                            type="text"
                            placeholder="Search projects, files, or commands..."
                            className="w-full pl-11 pr-4 py-2.5 bg-gray-900/50 border border-gray-800 rounded-lg text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 transition-all"
                        />
                        <kbd className="absolute right-4 top-1/2 -translate-y-1/2 px-2 py-0.5 text-xs text-gray-500 bg-gray-800 rounded">
                            ⌘K
                        </kbd>
                    </div>
                </div>

                {/* Right Section */}
                <div className="flex items-center gap-4 ml-6">
                    {/* Notifications */}
                    <button className="relative p-2 text-gray-400 hover:text-white hover:bg-gray-800/50 rounded-lg transition-colors">
                        <FaBell className="text-lg" />
                        <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-blue-500 rounded-full" />
                    </button>

                    {/* User Menu */}
                    <button className="flex items-center gap-3 p-1.5 pr-4 bg-gray-900/50 hover:bg-gray-800/50 rounded-lg transition-colors border border-gray-800">
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center">
                            <FaUser className="text-sm text-white" />
                        </div>
                        <span className="text-sm text-gray-300">User</span>
                    </button>
                </div>
            </div>
        </header>
    );
}
