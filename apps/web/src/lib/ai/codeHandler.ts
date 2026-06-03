/**
 * AI Code Handler Module
 * 
 * Processes AI-generated code by:
 * 1. Injecting OIDs into JSX elements
 * 2. Updating OID mappings in CodeManager
 * 3. Creating undo-able actions
 * 4. Saving to file system via SandboxManager
 * 
 * @module src/lib/ai/codeHandler
 */

import { injectOids, buildOidMapping, hasOids } from '@/lib/parser';
import { createAction, AiGenerateAction } from '@/types/actions';
import { getEditorEngineInstance } from '@/stores/editor';

// ============================================================================
// Types
// ============================================================================

export interface AiCodeResult {
    success: boolean;
    error?: string;
    processedCode?: string;
}

export interface ParsedCodeBlock {
    filePath: string;
    code: string;
    language?: string;
}

export interface ApplyChangesResult {
    success: boolean;
    appliedCount: number;
    errors: string[];
}

// ============================================================================
// Main Handler
// ============================================================================

/**
 * Handle AI-generated code - inject OIDs, update state, and save file.
 * 
 * This is the main entry point for processing AI output.
 * 
 * @param filePath - Target file path (relative to frontend root)
 * @param rawCode - Raw code from AI (may or may not have OIDs)
 * @param prompt - Optional: the user prompt that generated this code (for action description)
 * @returns Result object with success status and processed code or error
 * 
 * @example
 * const result = await handleAiCodeGeneration(
 *   'src/components/Button.tsx',
 *   '...',
 *   'Create a button with hover effect'
 * );
 */
export async function handleAiCodeGeneration(
    filePath: string,
    rawCode: string,
    prompt?: string
): Promise<AiCodeResult> {
    const engine = getEditorEngineInstance();

    if (!engine) {
        return {
            success: false,
            error: 'Editor engine not initialized',
        };
    }

    try {
        // 1. Get current file content for undo capability
        const currentCode = engine.codeManager?.getFile(filePath) || '';

        // 2. Inject OIDs into generated code if not present
        // 2. Inject OIDs into generated code if needed
        // We use the robust injection that handles mixed content (some OIDs present, some missing)
        let processedCode = rawCode;
        const injectionResult = injectOids(rawCode, filePath);

        if (injectionResult.modified) {
            processedCode = injectionResult.code;
            console.log('[AI Handler] Injected OIDs into generated code');
        }

        // 3. Build OID mapping for new code
        const newMapping = buildOidMapping(processedCode, filePath);

        // 4. Create AI generate action (for undo/redo)
        const fileName = filePath.split('/').pop() || 'file';
        const description = prompt
            ? `AI: ${prompt.slice(0, 50)}${prompt.length > 50 ? '...' : ''}`
            : `AI generated code in ${fileName}`;

        const action = createAction<AiGenerateAction>({
            type: 'ai-generate',
            targetOid: 'file', // File-level action, not element-specific
            filePath,
            prompt: prompt || '',
            description,
            before: { code: currentCode },
            after: { code: processedCode },
        });

        // 5. Write file to disk via SandboxManager FIRST
        // If the write fails, we don't update in-memory state — prevents
        // CodeManager thinking it has new code while disk has old code.
        if (engine.sandboxManager) {
            await engine.sandboxManager.writeFile(filePath, processedCode);
        }

        // 6. Update codeManager state (only after successful write)
        if (engine.codeManager) {
            engine.codeManager.files.set(filePath, processedCode);

            // 7. Merge OID mappings
            newMapping.forEach((value, key) => {
                engine.codeManager!.oidMap.set(key, value);
            });
        }

        // 8. Add to history (enables undo)
        if (engine.historyManager) {
            engine.historyManager.push(action);
        }

        console.log(`[AI Handler] Successfully applied AI code to: ${filePath}`);

        return {
            success: true,
            processedCode,
        };
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        console.error('[AI Handler] Failed to apply generated code:', error);

        return {
            success: false,
            error: errorMessage,
        };
    }
}

// ============================================================================
// Response Parsing
// ============================================================================

/**
 * Parse AI response text for code blocks with file path annotations.
 * 
 * Supports multiple formats:
 * - ```tsx // filepath: src/app/page.tsx
 * - ```typescript // file: src/utils.ts
 * - Code blocks without path annotation (defaults to src/app/page.tsx)
 * 
 * @param response - Full AI response text
 * @returns Array of parsed code blocks with file paths
 * 
 * @example
 * const blocks = parseAiResponseForCode(response);
 * // [{ filePath: 'src/components/Button.tsx', code: '...', language: 'tsx' }]
 */
export function parseAiResponseForCode(response: string): ParsedCodeBlock[] {
    const results: ParsedCodeBlock[] = [];

    // Match fenced code blocks with optional file path comments
    // Supports: tsx, typescript, ts, jsx, javascript, js
    const codeBlockRegex = /```(tsx?|jsx?|typescript|javascript)\s*(?:\/\/\s*(?:filepath:|file:)\s*(\S+))?\n([\s\S]*?)```/gi;

    let match;
    while ((match = codeBlockRegex.exec(response)) !== null) {
        const language = match[1].toLowerCase();
        const filePath = match[2]?.trim() || 'src/app/page.tsx'; // Default path
        const code = match[3].trim();

        // Skip empty code blocks
        if (!code) continue;

        // Skip very short blocks (likely not actual code)
        if (code.length < 10) continue;

        results.push({
            filePath: normalizeFilePath(filePath),
            code,
            language,
        });
    }

    return results;
}

/**
 * Normalize file path to ensure consistent format.
 */
function normalizeFilePath(path: string): string {
    // Remove leading slash or ./ if present
    let normalized = path.replace(/^(\.\/|\/)+/, '');

    // Ensure .tsx extension for component files if none specified
    if (!normalized.includes('.')) {
        normalized += '.tsx';
    }

    // Ensure path starts with src/ if it doesn't have a clear prefix
    if (!normalized.startsWith('src/') &&
        !normalized.startsWith('app/') &&
        !normalized.startsWith('pages/') &&
        !normalized.startsWith('components/')) {
        normalized = `src/${normalized}`;
    }

    return normalized;
}

// ============================================================================
// Batch Operations
// ============================================================================

/**
 * Apply multiple AI-generated code changes.
 * 
 * Useful when AI response contains multiple file changes.
 * Processes each change sequentially and collects errors.
 * 
 * @param changes - Array of code changes to apply
 * @param prompt - Optional: shared prompt for all changes
 * @returns Result with count of successful applies and any errors
 * 
 * @example
 * const codeBlocks = parseAiResponseForCode(aiResponse);
 * const result = await applyAiCodeChanges(codeBlocks, userPrompt);
 */
export async function applyAiCodeChanges(
    changes: ParsedCodeBlock[],
    prompt?: string
): Promise<ApplyChangesResult> {
    const errors: string[] = [];
    let appliedCount = 0;

    for (const change of changes) {
        const result = await handleAiCodeGeneration(
            change.filePath,
            change.code,
            prompt
        );

        if (result.success) {
            appliedCount++;
        } else {
            errors.push(`${change.filePath}: ${result.error}`);
        }
    }

    return {
        success: errors.length === 0,
        appliedCount,
        errors,
    };
}

// ============================================================================
// Utilities
// ============================================================================

/**
 * Extract just the first code block from AI response.
 * Useful for single-file generation scenarios.
 */
export function extractFirstCodeBlock(response: string): ParsedCodeBlock | null {
    const blocks = parseAiResponseForCode(response);
    return blocks.length > 0 ? blocks[0] : null;
}

/**
 * Check if a response contains any code blocks.
 */
export function hasCodeBlocks(response: string): boolean {
    return /```(?:tsx?|jsx?|typescript|javascript)/i.test(response);
}
