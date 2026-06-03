'use client';
import styles from './Auth.module.css';


/**
 * AuthBackground Component
 * 
 * A visually stunning gradient background with spotlight/beam effect
 * Used in the right panel of authentication pages (login/register)
 * 
 * Features:
 * - Blue gradient with spotlight cone effect
 * - Grainy texture overlay
 * - Rounded corners with padding from container edge
 */



export default function AuthBackground() {
    return (
        <div className="relative h-full w-full p-6 pl-0">
            <div className="relative h-full w-full rounded-2xl overflow-hidden bg-[#0c1929]">

                <div className={styles.authBg}></div>

                {/* SVG Noise Filter Definition */}
                <svg
                    className="absolute w-0 h-0 hidden"
                    style={{ position: 'absolute', width: 0, height: 0 }}
                    aria-hidden="true"
                >
                    <defs>
                        <filter id="noiseFilter">
                            <feTurbulence
                                type="fractalNoise"
                                baseFrequency="3"
                                numOctaves="4"
                                stitchTiles="stitch"
                            />
                        </filter>
                    </defs>
                </svg>

                {/* Noise Overlay Layer */}
                <div className={styles.noiseOverlay}></div>
            </div>
        </div>
    );
}
