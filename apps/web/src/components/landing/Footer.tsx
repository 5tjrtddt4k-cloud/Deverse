import Link from 'next/link';
import { FaGithub, FaTwitter, FaDiscord } from 'react-icons/fa';

export default function Footer() {
    return (
        <footer className="relative bg-[#0a0a0a] border-t border-gray-800/50">
            <div className="max-w-7xl mx-auto px-6 py-16">
                <div className="grid md:grid-cols-4 gap-12 mb-12">
                    {/* Brand */}
                    <div className="md:col-span-1">
                        <Link href="/" className="flex items-center gap-2 mb-4">
                            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center">
                                <span className="text-white font-bold text-lg">D</span>
                            </div>
                            <span className="text-white font-semibold text-xl">Deverse</span>
                        </Link>
                        <p className="text-gray-500 text-sm mb-6">
                            Build production-ready applications with the power of AI.
                        </p>
                        <div className="flex gap-4">
                            <a href="#" className="w-10 h-10 rounded-lg bg-gray-800/50 hover:bg-gray-800 flex items-center justify-center text-gray-400 hover:text-white transition-colors">
                                <FaGithub />
                            </a>
                            <a href="#" className="w-10 h-10 rounded-lg bg-gray-800/50 hover:bg-gray-800 flex items-center justify-center text-gray-400 hover:text-white transition-colors">
                                <FaTwitter />
                            </a>
                            <a href="#" className="w-10 h-10 rounded-lg bg-gray-800/50 hover:bg-gray-800 flex items-center justify-center text-gray-400 hover:text-white transition-colors">
                                <FaDiscord />
                            </a>
                        </div>
                    </div>

                    {/* Links */}
                    <div>
                        <h4 className="text-white font-semibold mb-4">Product</h4>
                        <ul className="space-y-3">
                            <li><Link href="#features" className="text-gray-500 hover:text-gray-300 text-sm transition-colors">Features</Link></li>
                            <li><Link href="#pricing" className="text-gray-500 hover:text-gray-300 text-sm transition-colors">Pricing</Link></li>
                            <li><Link href="#" className="text-gray-500 hover:text-gray-300 text-sm transition-colors">Documentation</Link></li>
                            <li><Link href="#" className="text-gray-500 hover:text-gray-300 text-sm transition-colors">Changelog</Link></li>
                        </ul>
                    </div>

                    <div>
                        <h4 className="text-white font-semibold mb-4">Company</h4>
                        <ul className="space-y-3">
                            <li><Link href="#" className="text-gray-500 hover:text-gray-300 text-sm transition-colors">About</Link></li>
                            <li><Link href="#" className="text-gray-500 hover:text-gray-300 text-sm transition-colors">Blog</Link></li>
                            <li><Link href="#" className="text-gray-500 hover:text-gray-300 text-sm transition-colors">Careers</Link></li>
                            <li><Link href="#" className="text-gray-500 hover:text-gray-300 text-sm transition-colors">Contact</Link></li>
                        </ul>
                    </div>

                    <div>
                        <h4 className="text-white font-semibold mb-4">Legal</h4>
                        <ul className="space-y-3">
                            <li><Link href="#" className="text-gray-500 hover:text-gray-300 text-sm transition-colors">Privacy Policy</Link></li>
                            <li><Link href="#" className="text-gray-500 hover:text-gray-300 text-sm transition-colors">Terms of Service</Link></li>
                            <li><Link href="#" className="text-gray-500 hover:text-gray-300 text-sm transition-colors">Cookie Policy</Link></li>
                        </ul>
                    </div>
                </div>

                {/* Bottom */}
                <div className="pt-8 border-t border-gray-800/50 flex flex-col md:flex-row items-center justify-between gap-4">
                    <p className="text-gray-500 text-sm">
                        © 2024 Deverse. All rights reserved.
                    </p>
                    <p className="text-gray-600 text-sm">
                        Made with ❤️ for developers
                    </p>
                </div>
            </div>
        </footer>
    );
}
