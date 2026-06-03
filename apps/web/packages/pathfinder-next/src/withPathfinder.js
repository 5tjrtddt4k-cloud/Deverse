/**
 * withPathfinder — next.config.ts wrapper for DEVERSE Pathfinder
 *
 * Wraps the user's existing Next.js config and, when DEVERSE_EDITOR=true:
 *
 * Phase 1 (--webpack mode):
 *   Registers the Pathfinder webpack loader (enforce:'pre') — injects data-dev-id
 *   at build time so source files stay clean.
 *
 * Phase 2 (Turbopack mode, default next dev):
 *   Registers the same loader via turbopack.rules — same transform, no WASM needed,
 *   runs natively in Turbopack for faster HMR. No --webpack flag required.
 *
 * The active phase is controlled by the DEVERSE_PATHFINDER_PHASE env var:
 *   DEVERSE_PATHFINDER_PHASE=2  → turbopack.rules (Turbopack, next dev) [default]
 *   DEVERSE_PATHFINDER_PHASE=1  → webpack loader (Webpack, next dev --webpack)
 *
 * Usage in user project's next.config.ts:
 *   const { withPathfinder } = require('./.deverse/pathfinder-next/withPathfinder.js');
 *   export default withPathfinder(nextConfig);
 *
 * Delivered files (copied by backend into user sandbox at .deverse/pathfinder-next/):
 *   withPathfinder.js  — this file (no compilation needed)
 *   loader.js          — esbuild-bundled webpack/turbopack loader
 */

'use strict';

const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------------------
// PreloadInjectPlugin — Webpack plugin (Phase 1 only) that:
//   a) Registers a virtual asset  /__deverse_preload.js  served from the host
//      file at DEVERSE_PRELOAD_SCRIPT_PATH
//   b) Injects  <script src="/__deverse_preload.js"></script>  into every HTML
//      asset produced by Next.js before the first <script> or </head> tag.
// ---------------------------------------------------------------------------
class PreloadInjectPlugin {
    constructor(preloadScriptPath) {
        this.preloadScriptPath = preloadScriptPath;
        this.pluginName = 'DeversePreloadInjectPlugin';
    }

    apply(compiler) {
        const { pluginName, preloadScriptPath } = this;

        compiler.hooks.thisCompilation.tap(pluginName, (compilation) => {
            let preloadContent = '';
            try {
                preloadContent = fs.readFileSync(preloadScriptPath, 'utf8');
            } catch (err) {
                console.warn(`[withPathfinder] Could not read preload script at ${preloadScriptPath}:`, err.message);
                return;
            }

            compilation.hooks.processAssets.tap(
                { name: pluginName, stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONS },
                (assets) => {
                    if (!assets['__deverse_preload.js']) {
                        const { RawSource } = compiler.webpack.sources;
                        assets['__deverse_preload.js'] = new RawSource(preloadContent);
                    }
                }
            );

            compilation.hooks.processAssets.tap(
                { name: pluginName, stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_OPTIMIZE_INLINE },
                (assets) => {
                    const scriptTag = '<script src="/__deverse_preload.js"></script>';
                    for (const [assetName, asset] of Object.entries(assets)) {
                        if (!assetName.endsWith('.html')) continue;
                        const html = asset.source();
                        if (typeof html !== 'string') continue;
                        if (html.includes('__deverse_preload.js')) continue;

                        const insertBefore = html.indexOf('<script') !== -1
                            ? '<script'
                            : '</head>';
                        const injected = html.replace(insertBefore, `${scriptTag}\n    ${insertBefore}`);
                        const { RawSource } = compiler.webpack.sources;
                        assets[assetName] = new RawSource(injected);
                    }
                }
            );
        });
    }
}

/**
 * @param {import('next').NextConfig} nextConfig
 * @returns {import('next').NextConfig}
 */
module.exports.withPathfinder = function withPathfinder(nextConfig = {}) {
    const originalWebpack = nextConfig.webpack;
    const phase = parseInt(process.env.DEVERSE_PATHFINDER_PHASE || '2', 10);
    const loaderPath = path.resolve(__dirname, 'loader.js');

    // ── Phase 2: turbopack.rules ─────────────────────────────────────────────
    // Registers our loader via Turbopack's native rules API instead of webpack.
    // Same loader.js artifact — no WASM plugin needed. Turbopack supports
    // webpack loaders that return JavaScript, which is exactly what ours does.
    if (process.env.DEVERSE_EDITOR === 'true' && phase === 2) {
        if (!fs.existsSync(loaderPath)) {
            console.warn('[withPathfinder] Phase 2: loader.js not found at', loaderPath);
        } else {
            const existingTurbopack = nextConfig.turbopack || {};
            const existingRules = existingTurbopack.rules || {};

            const turbopackConfig = {
                ...existingTurbopack,
                rules: {
                    ...existingRules,
                    // Match JSX and TSX files — Turbopack glob uses micromatch syntax
                    '**/*.{jsx,tsx}': {
                        loaders: [
                            {
                                loader: loaderPath,
                                options: { root: process.cwd() },
                            },
                        ],
                        // No 'as' — Turbopack infers the type from the original extension.
                        // Setting 'as: *.tsx' caused double-extension (app-sidebar.tsx.tsx).
                    },
                },
            };

            console.log('[withPathfinder] Phase 2: turbopack.rules registered (Turbopack mode, no --webpack)');

            // In Phase 2, return early — no webpack function needed.
            // Keeping a webpack() fn when using Turbopack causes a Next.js 16 warning.
            const result = { ...nextConfig, turbopack: turbopackConfig };
            if (typeof originalWebpack === 'function') {
                result.webpack = originalWebpack;
            } else {
                delete result.webpack;
            }
            return result;
        }
    }

    // ── Phase 1: webpack loader (fallback / explicit --webpack mode) ─────────
    return {
        ...nextConfig,
        webpack(config, options) {
            if (process.env.DEVERSE_EDITOR === 'true') {
                if (!fs.existsSync(loaderPath)) {
                    console.warn('[withPathfinder] Phase 1: loader.js not found at', loaderPath);
                } else {
                    config.module.rules.push({
                        test: /\.[jt]sx$/,
                        exclude: /node_modules/,
                        enforce: 'pre',
                        use: [
                            {
                                loader: loaderPath,
                                options: { root: process.cwd() },
                            },
                        ],
                    });

                    const preloadScriptPath = process.env.DEVERSE_PRELOAD_SCRIPT_PATH
                        || '/opt/deverse/preload/__deverse_preload.js';

                    if (fs.existsSync(preloadScriptPath)) {
                        config.plugins = config.plugins || [];
                        config.plugins.push(new PreloadInjectPlugin(preloadScriptPath));
                    } else {
                        console.warn(
                            `[withPathfinder] Preload script not found at ${preloadScriptPath}. ` +
                            'Set DEVERSE_PRELOAD_SCRIPT_PATH to fix.'
                        );
                    }
                }
            }

            if (typeof originalWebpack === 'function') {
                return originalWebpack(config, options);
            }

            return config;
        },
    };
};
