/// <reference types="bun-types" />
import { describe, it, expect } from "bun:test";
import { existsSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const projectRoot = process.cwd();

describe("Week 2: Build, Connection & Frame Check", () => {

    describe("1. Preload Build Script (Task 1.7)", () => {
        it('build-preload.js exists', () => {
            const buildScriptPath = join(projectRoot, 'scripts/build-preload.js');
            expect(existsSync(buildScriptPath)).toBe(true);
        });

        it('__deverse_preload.js exists in public/', () => {
            const preloadPath = join(projectRoot, 'public/__deverse_preload.js');
            expect(existsSync(preloadPath)).toBe(true);
        });

        it('Preload script content validation', () => {
            const preloadPath = join(projectRoot, 'public/__deverse_preload.js');
            if (existsSync(preloadPath)) {
                const stats = statSync(preloadPath);
                expect(stats.size).toBeGreaterThan(0);
                expect(stats.size).toBeLessThan(100000); // Reasonable size check

                const content = readFileSync(preloadPath, 'utf-8');
                // Check if it looks like an IIFE or bundled code
                const isIIFE = content.includes('var DeversePreload') || content.trim().startsWith('(') || content.includes('(() => {');
                expect(isIIFE).toBe(true);

                expect(content).toContain('connect'); // Uses Penpal v7 connect()
            }
        });

        it('package.json has build:preload script', () => {
            const pkgJson = JSON.parse(readFileSync(join(projectRoot, 'package.json'), 'utf-8'));
            expect(pkgJson.scripts).toHaveProperty('build:preload');
            expect(pkgJson.scripts.dev).toContain('build:preload');
        });
    });

    describe("2. Penpal Parent Connection (Task 1.8)", () => {
        const connectionPath = join(projectRoot, 'src/lib/penpal/connection.ts');

        it('connection.ts exists', () => {
            expect(existsSync(connectionPath)).toBe(true);
        });

        it('connection.ts exports correct functions', () => {
            if (existsSync(connectionPath)) {
                const content = readFileSync(connectionPath, 'utf-8');
                expect(content).toContain('export');
                expect(content).toContain('connectToFrame');
                expect(content).toContain('getConnection');
                expect(content).toContain('disconnectFrame');
                expect(content).toContain('connect'); // Uses Penpal v7 API
            }
        });

        it('penpal/index.ts barrel export exists', () => {
            const penpalIndexPath = join(projectRoot, 'src/lib/penpal/index.ts');
            expect(existsSync(penpalIndexPath)).toBe(true);
        });
    });

    describe("3. Frame Component (Task 1.9)", () => {
        const framePath = join(projectRoot, 'src/components/editor/Canvas/Frame.tsx');

        it('Frame.tsx exists', () => {
            expect(existsSync(framePath)).toBe(true);
        });

        it('Frame.tsx content validation', () => {
            if (existsSync(framePath)) {
                const content = readFileSync(framePath, 'utf-8');
                expect(content).toContain('iframe');
                expect(content).toContain('connectFrame');
                expect(content).toMatch(/onLoad|handleLoad/i);
                expect(content).toMatch(/observer|useRef/);
                expect(content).toContain('FrameProps');
                expect(content).toContain('sandbox');
            }
        });

        it('Canvas/index.ts barrel export exists', () => {
            const canvasIndexPath = join(projectRoot, 'src/components/editor/Canvas/index.ts');
            expect(existsSync(canvasIndexPath)).toBe(true);
        });
    });

    describe("4. Preload Check Utilities (Task 1.10)", () => {
        const checkPath = join(projectRoot, 'src/lib/preload/check.ts');

        it('check.ts exists', () => {
            expect(existsSync(checkPath)).toBe(true);
        });

        it('check.ts exports correct functions', () => {
            if (existsSync(checkPath)) {
                const content = readFileSync(checkPath, 'utf-8');
                expect(content).toContain('getPreloadStatus');
                expect(content).toMatch(/debugPreloadIssues|debug/);
                expect(content).toContain('PreloadStatus');
            }
        });
    });

    describe("5. Type Definitions", () => {
        const preloadTypesPath = join(projectRoot, 'src/types/preload.ts');

        it('preload.ts types exist', () => {
            expect(existsSync(preloadTypesPath)).toBe(true);
        });

        it('preload.ts definitions', () => {
            if (existsSync(preloadTypesPath)) {
                const content = readFileSync(preloadTypesPath, 'utf-8');
                expect(content).toContain('LayerNode');
                expect(content).toContain('PreloadMethods');
                expect(content).toContain('ParentMethods');
                expect(content).toContain('ConnectionState');
            }
        });
    });
});
