'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';

export default function Hero() {
    const heroRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleMouseMove = (e: MouseEvent) => {
            if (!heroRef.current) return;
            const { clientX, clientY } = e;
            const { innerWidth, innerHeight } = window;
            const x = (clientX / innerWidth - 0.5) * 20;
            const y = (clientY / innerHeight - 0.5) * 20;

            heroRef.current.style.setProperty('--mouse-x', `${x}px`);
            heroRef.current.style.setProperty('--mouse-y', `${y}px`);
        };

        window.addEventListener('mousemove', handleMouseMove);
        return () => window.removeEventListener('mousemove', handleMouseMove);
    }, []);

    return (
        <section
            ref={heroRef}
            className="relative min-h-screen flex items-center justify-center overflow-hidden pt-20"
            style={{ '--mouse-x': '0px', '--mouse-y': '0px' } as React.CSSProperties}
        >
            {/* Animated Background */}
            <div className="absolute inset-0 bg-[#0a0a0a]">
                {/* Primary glow */}
                <div
                    className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-gradient-to-r from-blue-600/30 via-purple-600/20 to-blue-600/30 rounded-full blur-[120px] animate-pulse"
                    style={{
                        transform: `translate(calc(-50% + var(--mouse-x)), calc(-50% + var(--mouse-y)))`
                    }}
                />
                {/* Secondary glow */}
                <div className="absolute top-1/4 right-1/4 w-[400px] h-[400px] bg-blue-500/20 rounded-full blur-[100px] animate-pulse delay-1000" />
                <div className="absolute bottom-1/4 left-1/4 w-[300px] h-[300px] bg-purple-500/15 rounded-full blur-[80px] animate-pulse delay-500" />
                {/* Grid overlay */}
                <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:64px_64px]" />
            </div>

            {/* Content */}
            <div className="relative z-10 max-w-5xl mx-auto px-6 text-center">
                {/* Badge */}
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-gray-800 bg-gray-900/50 backdrop-blur-sm mb-8 animate-fade-in">
                    <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                    <span className="text-gray-400 text-sm">Now in Alpha • Building the future of development</span>
                </div>

                {/* Main Heading */}
                <h1 className="text-5xl md:text-7xl font-bold text-white mb-6 leading-tight animate-fade-in-up">
                    Build Apps with
                    <br />
                    <span className="bg-gradient-to-r from-blue-400 via-purple-400 to-blue-400 bg-clip-text text-transparent animate-gradient">
                        AI-Powered Speed
                    </span>
                </h1>

                {/* Subtitle */}
                <p className="text-lg md:text-xl text-gray-400 max-w-2xl mx-auto mb-10 animate-fade-in-up delay-100">
                    Deverse is your AI development companion. Describe what you want to build,
                    and watch as intelligent agents create production-ready applications in minutes.
                </p>

                {/* CTA Buttons */}
                <div className="flex flex-col sm:flex-row items-center justify-center gap-4 animate-fade-in-up delay-200">
                    <Link
                        href="/register"
                        className="group relative px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl transition-all duration-300 hover:shadow-2xl hover:shadow-blue-500/30 hover:scale-105"
                    >
                        <span className="relative z-10">Start Building Free</span>
                        <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                    </Link>
                    <Link
                        href="#how-it-works"
                        className="px-8 py-4 border border-gray-700 hover:border-gray-600 text-gray-300 hover:text-white font-medium rounded-xl transition-all duration-300 hover:bg-gray-800/50"
                    >
                        See How It Works
                    </Link>
                </div>

                {/* Stats */}
                <div className="mt-16 grid grid-cols-3 gap-8 max-w-lg mx-auto animate-fade-in-up delay-300">
                    <div className="text-center">
                        <div className="text-3xl font-bold text-white">10x</div>
                        <div className="text-sm text-gray-500">Faster Development</div>
                    </div>
                    <div className="text-center border-x border-gray-800">
                        <div className="text-3xl font-bold text-white">AI</div>
                        <div className="text-sm text-gray-500">Powered Agents</div>
                    </div>
                    <div className="text-center">
                        <div className="text-3xl font-bold text-white">∞</div>
                        <div className="text-sm text-gray-500">Possibilities</div>
                    </div>
                </div>
            </div>

            {/* Scroll Indicator */}
            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce">
                <div className="w-6 h-10 rounded-full border-2 border-gray-600 flex items-start justify-center p-2">
                    <div className="w-1.5 h-3 bg-gray-500 rounded-full animate-scroll" />
                </div>
            </div>
        </section>
    );
}
