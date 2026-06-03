/**
 * Build script for DEVERSE preload modules
 * Bundles all preload modules into a single minified IIFE for injection into user projects
 */

const esbuild = require('esbuild');
const path = require('path');
const fs = require('fs');

const ENTRY_POINT = path.resolve(__dirname, '../src/lib/preload/index.ts');
const OUTPUT_FILE = path.resolve(__dirname, '../public/__deverse_preload.js');
const MAX_SIZE_KB = 50;

async function build() {
    console.log('🔨 Building DEVERSE preload script...\n');

    // Verify entry point exists
    if (!fs.existsSync(ENTRY_POINT)) {
        console.error(`❌ Entry point not found: ${ENTRY_POINT}`);
        process.exit(1);
    }

    try {
        const result = await esbuild.build({
            entryPoints: [ENTRY_POINT],
            bundle: true,
            minify: true,
            format: 'iife',
            globalName: 'DeversePreload',
            outfile: OUTPUT_FILE,
            target: ['es2020'],
            platform: 'browser',
            define: {
                'process.env.NODE_ENV': '"production"'
            },
            // Include source map for debugging (optional, can be removed for production)
            sourcemap: false,
            // Tree-shaking for smaller bundle
            treeShaking: true,
            // Metafile for bundle analysis
            metafile: true,
        });

        // Check output file size
        const stats = fs.statSync(OUTPUT_FILE);
        const sizeKB = (stats.size / 1024).toFixed(2);
        const sizeOK = stats.size < MAX_SIZE_KB * 1024;

        console.log('📦 Bundle Details:');
        console.log(`   Output: ${OUTPUT_FILE}`);
        console.log(`   Size: ${sizeKB} KB ${sizeOK ? '✅' : '⚠️  (exceeds target of ' + MAX_SIZE_KB + 'KB)'}`);

        // Log input files
        if (result.metafile) {
            const inputs = Object.keys(result.metafile.inputs);
            console.log(`   Inputs: ${inputs.length} files bundled`);
        }

        console.log('\n✅ Preload script built successfully!');

        if (!sizeOK) {
            console.warn(`\n⚠️  Warning: Bundle size (${sizeKB}KB) exceeds target (${MAX_SIZE_KB}KB)`);
            console.warn('   Consider optimizing imports or splitting code.');
        }

        return result;
    } catch (error) {
        console.error('❌ Build failed:', error.message);
        if (error.errors) {
            error.errors.forEach((err) => {
                console.error(`   ${err.location?.file}:${err.location?.line} - ${err.text}`);
            });
        }
        process.exit(1);
    }
}

// Run build
build();
