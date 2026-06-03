'use client';

import { FaRobot, FaCode, FaRocket, FaDatabase, FaPaintBrush, FaShieldAlt } from 'react-icons/fa';

const features = [
    {
        icon: FaRobot,
        title: 'AI-Powered Development',
        description: 'Intelligent agents understand your requirements and write clean, production-ready code automatically.',
        gradient: 'from-blue-500 to-cyan-500',
    },
    {
        icon: FaCode,
        title: 'Full-Stack Generation',
        description: 'Generate complete applications with frontend, backend, and database in one seamless flow.',
        gradient: 'from-purple-500 to-pink-500',
    },
    {
        icon: FaRocket,
        title: 'Instant Deployment',
        description: 'Deploy your applications instantly with containerized environments and automatic scaling.',
        gradient: 'from-orange-500 to-red-500',
    },
    {
        icon: FaDatabase,
        title: 'Database Management',
        description: 'Visual database designer with automatic migrations and real-time data synchronization.',
        gradient: 'from-green-500 to-emerald-500',
    },
    {
        icon: FaPaintBrush,
        title: 'Design System',
        description: 'Beautiful UI components with customizable themes that match your brand perfectly.',
        gradient: 'from-pink-500 to-rose-500',
    },
    {
        icon: FaShieldAlt,
        title: 'Built-in Security',
        description: 'Enterprise-grade security with authentication, authorization, and data encryption.',
        gradient: 'from-indigo-500 to-purple-500',
    },
];

export default function Features() {
    return (
        <section id="features" className="relative py-32 bg-[#0a0a0a]">
            {/* Background Effects */}
            <div className="absolute inset-0 overflow-hidden">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-blue-600/5 rounded-full blur-[120px]" />
            </div>

            <div className="relative z-10 max-w-7xl mx-auto px-6">
                {/* Section Header */}
                <div className="text-center mb-20">
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-gray-800 bg-gray-900/50 mb-6">
                        <span className="text-blue-400 text-sm font-medium">Features</span>
                    </div>
                    <h2 className="text-4xl md:text-5xl font-bold text-white mb-6">
                        Everything You Need to
                        <br />
                        <span className="bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
                            Build Faster
                        </span>
                    </h2>
                    <p className="text-gray-400 text-lg max-w-2xl mx-auto">
                        Powerful tools and AI assistants that handle the heavy lifting,
                        so you can focus on bringing your ideas to life.
                    </p>
                </div>

                {/* Features Grid */}
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {features.map((feature, index) => (
                        <div
                            key={index}
                            className="group relative p-8 rounded-2xl border border-gray-800/50 bg-gradient-to-b from-gray-900/50 to-gray-900/20 backdrop-blur-sm hover:border-gray-700/50 transition-all duration-500 hover:-translate-y-1"
                        >
                            {/* Hover Glow */}
                            <div className={`absolute inset-0 rounded-2xl bg-gradient-to-br ${feature.gradient} opacity-0 group-hover:opacity-5 transition-opacity duration-500`} />

                            {/* Icon */}
                            <div className={`w-14 h-14 rounded-xl bg-gradient-to-br ${feature.gradient} p-0.5 mb-6`}>
                                <div className="w-full h-full rounded-xl bg-gray-900 flex items-center justify-center">
                                    <feature.icon className={`text-2xl bg-gradient-to-br ${feature.gradient} bg-clip-text text-transparent`} style={{ color: 'white' }} />
                                </div>
                            </div>

                            {/* Content */}
                            <h3 className="text-xl font-semibold text-white mb-3 group-hover:text-blue-400 transition-colors">
                                {feature.title}
                            </h3>
                            <p className="text-gray-400 leading-relaxed">
                                {feature.description}
                            </p>

                            {/* Arrow */}
                            <div className="mt-6 flex items-center gap-2 text-gray-500 group-hover:text-blue-400 transition-colors">
                                <span className="text-sm font-medium">Learn more</span>
                                <svg className="w-4 h-4 group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                </svg>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}
