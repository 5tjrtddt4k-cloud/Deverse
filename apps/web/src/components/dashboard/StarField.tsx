'use client';

import { useRef, useEffect } from 'react';

const STAR_COUNT = 920;
const REPULSION_RADIUS = 50;
const REPULSION_STRENGTH = 5000;
const SPRING = 0.025;
const DAMPING = 0.47;

type Star = {
    ox: number; oy: number;
    x: number; y: number;
    vx: number; vy: number;
    size: number;
    baseOpacity: number;
    twinkleSpeed: number;
    twinklePhase: number;
};

export default function StarField() {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let w = window.innerWidth;
        let h = window.innerHeight;
        canvas.width = w;
        canvas.height = h;

        const mkStar = (): Star => {
            const ox = Math.random() * w;
            const oy = Math.random() * h;
            return {
                ox, oy, x: ox, y: oy, vx: 0, vy: 0,
                size: Math.random() < 0.08 ? Math.random() * 0.5 + 0.8 : Math.random() * 0.4 + 0.2,
                baseOpacity: Math.random() * 0.55 + 0.25,
                twinkleSpeed: Math.random() * 0.018 + 0.004,
                twinklePhase: Math.random() * Math.PI * 2,
            };
        };

        const stars: Star[] = Array.from({ length: STAR_COUNT }, mkStar);

        let mx = -9999;
        let my = -9999;
        let frame = 0;
        let rafId: number;

        const onMouse = (e: MouseEvent) => {
            const r = canvas.getBoundingClientRect();
            mx = e.clientX - r.left;
            my = e.clientY - r.top;
        };
        const onLeave = () => { mx = -9999; my = -9999; };
        const onResize = () => {
            w = window.innerWidth;
            h = window.innerHeight;
            canvas.width = w;
            canvas.height = h;
            stars.forEach(s => { Object.assign(s, mkStar()); });
        };

        window.addEventListener('mousemove', onMouse);
        window.addEventListener('mouseleave', onLeave);
        window.addEventListener('resize', onResize);

        const tick = () => {
            ctx.clearRect(0, 0, w, h);
            frame++;

            for (const s of stars) {
                const dx = s.x - mx;
                const dy = s.y - my;
                const dist2 = dx * dx + dy * dy;
                const dist = Math.sqrt(dist2);

                if (dist < REPULSION_RADIUS && dist > 0.5) {
                    const f = REPULSION_STRENGTH / (dist2 + 1);
                    s.vx += (dx / dist) * f;
                    s.vy += (dy / dist) * f;
                }

                s.vx += (s.ox - s.x) * SPRING;
                s.vy += (s.oy - s.y) * SPRING;
                s.vx *= DAMPING;
                s.vy *= DAMPING;
                s.x += s.vx;
                s.y += s.vy;

                const twinkle = 0.78 + 0.22 * Math.sin(frame * s.twinkleSpeed + s.twinklePhase);
                const alpha = s.baseOpacity * twinkle;

                ctx.beginPath();
                ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
                ctx.fill();
            }

            rafId = requestAnimationFrame(tick);
        };

        tick();

        return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener('mousemove', onMouse);
            window.removeEventListener('mouseleave', onLeave);
            window.removeEventListener('resize', onResize);
        };
    }, []);

    return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" style={{ pointerEvents: 'none' }} />;
}
