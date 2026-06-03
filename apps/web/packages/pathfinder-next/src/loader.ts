/**
 * Webpack loader for @deverse/pathfinder-next (Phase 1 — --webpack mode)
 *
 * This file is built with esbuild `bundle: true` so that @deverse/pathfinder-core
 * is inlined into a single self-contained loader.js artifact. The loader is
 * then copied into user project sandboxes at .deverse/pathfinder-next/loader.js,
 * where DEVERSE's node_modules are NOT available.
 *
 * Registration in next.config.ts (via withPathfinder wrapper):
 *   loader: require.resolve('./.deverse/pathfinder-next/loader.js')
 */

import { transformJSX } from '@deverse/pathfinder-core';
import type { LoaderContext } from 'webpack';

interface LoaderOptions {
    root?: string;
}

export default function pathfinderLoader(
    this: LoaderContext<LoaderOptions>,
    source: string
): void {
    const callback = this.async();
    const options = this.getOptions();
    const root = options.root || process.cwd();
    const filePath = this.resourcePath;

    // Only process JSX/TSX — Next.js may route other files through this loader
    if (!/\.[jt]sx$/.test(filePath)) {
        callback(null, source);
        return;
    }

    // Skip node_modules
    if (filePath.includes('node_modules')) {
        callback(null, source);
        return;
    }

    try {
        const result = transformJSX(source, { filePath, root });
        callback(null, result.code, result.map as any);
    } catch (err) {
        // On transform error, pass source through unchanged rather than failing build
        console.error('[pathfinder-loader] Transform error, passing through:', filePath, err);
        callback(null, source);
    }
}
