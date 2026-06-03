/**
 * Build script: bundles loader.ts + @deverse/pathfinder-core into a single
 * self-contained loader.js artifact suitable for copying into user sandboxes.
 *
 * The sandbox has no access to DEVERSE's node_modules, so every import must
 * be inlined. esbuild's `bundle: true` handles this automatically.
 *
 * Output: packages/pathfinder-next/dist/loader.js  (~50–100KB, zero deps)
 */

import * as esbuild from 'esbuild';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { copyFileSync, mkdirSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

await esbuild.build({
    entryPoints: [resolve(root, 'src/loader.ts')],
    outfile: resolve(root, 'dist/loader.js'),
    bundle: true,          // inline all deps (including pathfinder-core)
    platform: 'node',
    target: 'node18',
    format: 'cjs',
    minify: true,          // reduces ~1.6MB Babel bundle to ~600KB
    sourcemap: false,      // not needed in sandboxes
    external: [
        // webpack is provided by the user's project — do NOT bundle it
        'webpack',
        // Node built-ins
        'path', 'fs', 'os', 'url', 'module', 'crypto', 'stream',
        'buffer', 'events', 'util', 'assert',
    ],
    logLevel: 'info',
});

// Copy withPathfinder.js to dist alongside loader.js
mkdirSync(resolve(root, 'dist'), { recursive: true });
copyFileSync(
    resolve(root, 'src/withPathfinder.js'),
    resolve(root, 'dist/withPathfinder.js')
);

console.log('[pathfinder-next] loader.js + withPathfinder.js bundled successfully');
