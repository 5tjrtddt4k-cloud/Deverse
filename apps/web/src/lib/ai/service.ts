/**
 * AI Service Module
 * 
 * Handles communication with the backend AI generation endpoint.
 * Provides high-level functions for AI-powered code generation.
 * 
 * @module src/lib/ai/service
 */

import { buildEditorContext, buildAiRequestBody, type SelectedElementContext } from './contextBuilder';
import { parseAiResponseForCode, applyAiCodeChanges, type ParsedCodeBlock } from './codeHandler';

// ============================================================================
// Configuration
// ============================================================================

import { API_URL } from '@/config/env';

const API_BASE = API_URL;

// ============================================================================
// Types
// ============================================================================

export interface AiGenerateRequest {
    /** User's prompt */
    prompt: string;
    /** Whether to include selected element context */
    includeContext?: boolean;
}

export interface AiGenerateResponse {
    /** Whether the API call succeeded */
    success: boolean;
    /** Raw AI response text */
    response?: string;
    /** Parsed code blocks from response */
    codeChanges?: ParsedCodeBlock[];
    /** Error message if failed */
    error?: string;
}

export interface AiApplyResult {
    /** Whether all changes were applied */
    success: boolean;
    /** Number of files successfully updated */
    appliedCount: number;
    /** Any errors that occurred */
    errors: string[];
}

// ============================================================================
// API Functions
// ============================================================================

/**
 * Send a prompt to the AI generation endpoint.
 * 
 * @param projectId - Project UUID
 * @param request - Generation request with prompt and options
 * @param authToken - JWT auth token
 * @returns AI response with parsed code blocks
 * 
 * @example
 * const result = await generateWithAi(projectId, {
 *   prompt: 'Add a contact form',
 *   includeContext: true
 * }, token);
 */
export async function generateWithAi(
    projectId: string,
    request: AiGenerateRequest,
    authToken: string
): Promise<AiGenerateResponse> {
    try {
        // Build request body with optional context
        const body = buildAiRequestBody(request.prompt, request.includeContext ?? true);

        const response = await fetch(`${API_BASE}/api/projects/${projectId}/ai/generate/`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                // 'Authorization': `Bearer ${authToken}`, // Handled by HttpOnly cookie
            },
            body: JSON.stringify(body),
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.error || `API request failed: ${response.status}`);
        }

        const data = await response.json();

        // Parse response for code blocks
        const codeChanges = parseAiResponseForCode(data.response || '');

        return {
            success: true,
            response: data.response,
            codeChanges,
        };
    } catch (error) {
        console.error('[AI Service] Error:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'AI request failed',
        };
    }
}

/**
 * Generate code and apply it to the project.
 * 
 * Convenience function that combines generate + apply in one call.
 * 
 * @param projectId - Project UUID
 * @param prompt - User's prompt
 * @param authToken - JWT auth token
 * @returns Result with applied file count and any errors
 */
export async function generateAndApply(
    projectId: string,
    prompt: string,
    authToken: string
): Promise<AiApplyResult> {
    // 1. Generate code from AI
    const generateResult = await generateWithAi(
        projectId,
        { prompt, includeContext: true },
        authToken
    );

    if (!generateResult.success) {
        return {
            success: false,
            appliedCount: 0,
            errors: [generateResult.error || 'Generation failed'],
        };
    }

    // 2. Check if we have code changes
    if (!generateResult.codeChanges || generateResult.codeChanges.length === 0) {
        return {
            success: true,
            appliedCount: 0,
            errors: [],
        };
    }

    // 3. Apply changes
    const applyResult = await applyAiCodeChanges(generateResult.codeChanges, prompt);

    return {
        success: applyResult.success,
        appliedCount: applyResult.appliedCount,
        errors: applyResult.errors,
    };
}

// ============================================================================
// Preview Mode (for diff display)
// ============================================================================

/**
 * Generate code but don't apply - return for preview.
 * 
 * Used when you want to show a diff before applying changes.
 * 
 * @param projectId - Project UUID
 * @param prompt - User's prompt
 * @param authToken - JWT auth token
 * @returns Response with code changes for preview
 */
export async function generateForPreview(
    projectId: string,
    prompt: string,
    authToken: string
): Promise<AiGenerateResponse> {
    return generateWithAi(projectId, { prompt, includeContext: true }, authToken);
}

/**
 * Apply previously generated code changes.
 * 
 * Used after user confirms changes from preview.
 * 
 * @param codeChanges - Code changes to apply
 * @param prompt - Original prompt (for action description)
 * @returns Result with applied count and errors
 */
export async function applyPreviewedChanges(
    codeChanges: ParsedCodeBlock[],
    prompt: string
): Promise<AiApplyResult> {
    const result = await applyAiCodeChanges(codeChanges, prompt);
    return {
        success: result.success,
        appliedCount: result.appliedCount,
        errors: result.errors,
    };
}

// ============================================================================
// Utilities
// ============================================================================

/**
 * Check if the AI service is configured (backend URL available).
 */
export function isAiServiceConfigured(): boolean {
    return Boolean(API_BASE);
}

/**
 * Get the current selected element context for display.
 */
export function getCurrentContext(): SelectedElementContext | null {
    const context = buildEditorContext();
    return context?.selectedElement || null;
}
