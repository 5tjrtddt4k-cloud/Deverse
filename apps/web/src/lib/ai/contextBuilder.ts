/**
 * AI Context Builder Module
 * 
 * Builds context from the current editor state to provide
 * relevant information in AI prompts.
 * 
 * @module src/lib/ai/contextBuilder
 */

import { getEditorEngineInstance } from '@/stores/editor';

// ============================================================================
// Types
// ============================================================================

/**
 * Context about a selected element for AI prompts.
 */
export interface SelectedElementContext {
    /** The element's unique identifier */
    oid: string;
    /** HTML tag name (e.g., 'div', 'button') */
    tagName: string;
    /** CSS class names */
    className?: string;
    /** Component name if identifiable */
    componentName?: string;
    /** Source file path */
    filePath?: string;
    /** Line number in source */
    lineNumber?: number;
    /** Inline styles if any */
    inlineStyles?: Record<string, string>;
}

/**
 * Full editor context for AI prompts.
 */
export interface EditorContext {
    /** Context of selected element (if any) */
    selectedElement?: SelectedElementContext;
    /** Currently active project ID */
    projectId: string;
    /** Currently open file in code editor */
    currentFile?: string;
    /** Whether editor is in a specific mode */
    editorMode?: 'visual' | 'code' | 'split';
}

// ============================================================================
// Context Building
// ============================================================================

/**
 * Build context from the current editor state.
 * 
 * This gathers information about the selected element and editor state
 * to provide to the AI for context-aware code generation.
 * 
 * @returns Current editor context or null if engine not initialized
 * 
 * @example
 * const context = buildEditorContext();
 * if (context?.selectedElement) {
 *   console.log(`User has selected a ${context.selectedElement.tagName}`);
 * }
 */
export function buildEditorContext(): EditorContext | null {
    const engine = getEditorEngineInstance();

    if (!engine) {
        console.warn('[AI Context] Editor engine not initialized');
        return null;
    }

    const context: EditorContext = {
        projectId: engine.projectId || '',
    };

    // Get selected element info
    const selectedOid = engine.selectionManager?.firstSelectedOid;

    if (selectedOid && engine.selectionManager && engine.codeManager) {
        const node = engine.selectionManager.firstSelectedElement;
        const mapping = engine.codeManager.getOidMapping(selectedOid);

        context.selectedElement = {
            oid: selectedOid,
            tagName: node?.tagName || 'unknown',
            className: node?.className || undefined,
            componentName: node?.componentName || undefined,
            filePath: mapping?.filePath,
            lineNumber: mapping?.lineStart,
        };
    }

    return context;
}

// ============================================================================
// Prompt Formatting
// ============================================================================

/**
 * Format editor context as natural language for AI prompt.
 * 
 * Creates a human-readable description of the current selection
 * that can be prepended to user prompts.
 * 
 * @param context - Editor context to format
 * @returns Formatted context string or empty string if no context
 * 
 * @example
 * const context = buildEditorContext();
 * const contextText = formatContextForPrompt(context);
 * // "The user has selected a <button> element with className \"btn-primary\" 
 * //  in the Header component located in src/components/Header.tsx at line 24."
 */
export function formatContextForPrompt(context: EditorContext | null): string {
    if (!context?.selectedElement) {
        return '';
    }

    const el = context.selectedElement;
    const parts: string[] = [];

    parts.push(`The user has selected a <${el.tagName}> element`);

    if (el.className) {
        parts.push(`with className "${el.className}"`);
    }

    if (el.componentName) {
        parts.push(`in the ${el.componentName} component`);
    }

    if (el.filePath) {
        parts.push(`located in ${el.filePath}`);
    }

    if (el.lineNumber) {
        parts.push(`at line ${el.lineNumber}`);
    }

    parts.push('.');

    return parts.join(' ');
}

/**
 * Build a complete prompt with context for the AI.
 * 
 * @param userPrompt - The user's original prompt
 * @param includeContext - Whether to include element context (default: true)
 * @returns Full prompt with context prepended
 */
export function buildPromptWithContext(
    userPrompt: string,
    includeContext: boolean = true
): string {
    if (!includeContext) {
        return userPrompt;
    }

    const context = buildEditorContext();
    const contextText = formatContextForPrompt(context);

    if (contextText) {
        return `${contextText}\n\nUser request: ${userPrompt}`;
    }

    return userPrompt;
}

/**
 * Build API request body for AI generation endpoint.
 * 
 * @param prompt - User's prompt
 * @param includeContext - Whether to include element context
 * @returns Request body object for /api/projects/{id}/ai/generate/
 */
export function buildAiRequestBody(
    prompt: string,
    includeContext: boolean = true
): { prompt: string; context?: SelectedElementContext } {
    const body: { prompt: string; context?: SelectedElementContext } = {
        prompt,
    };

    if (includeContext) {
        const context = buildEditorContext();
        if (context?.selectedElement) {
            body.context = context.selectedElement;
        }
    }

    return body;
}
