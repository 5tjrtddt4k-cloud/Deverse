/**
 * AI Module Index
 * 
 * Entry point for AI-related utilities including code handling,
 * context building, and service integration.
 * 
 * @module src/lib/ai
 */

// ============================================================================
// Code Handler
// ============================================================================
export {
    handleAiCodeGeneration,
    parseAiResponseForCode,
    applyAiCodeChanges,
    extractFirstCodeBlock,
    hasCodeBlocks,
    type AiCodeResult,
    type ParsedCodeBlock,
    type ApplyChangesResult,
} from './codeHandler';

// ============================================================================
// Context Builder
// ============================================================================
export {
    buildEditorContext,
    formatContextForPrompt,
    buildPromptWithContext,
    buildAiRequestBody,
    type EditorContext,
    type SelectedElementContext,
} from './contextBuilder';

// ============================================================================
// AI Service
// ============================================================================
export {
    generateWithAi,
    generateAndApply,
    generateForPreview,
    applyPreviewedChanges,
    isAiServiceConfigured,
    getCurrentContext,
    type AiGenerateRequest,
    type AiGenerateResponse,
    type AiApplyResult,
} from './service';

