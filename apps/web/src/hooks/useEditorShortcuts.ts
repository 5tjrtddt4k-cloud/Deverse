'use client';

import { useEffect, useCallback, useState } from 'react';
import { useEditorEngine } from '@/stores';
import { useEditorEngine as useEditorEngineInstance } from '@/stores/editor';
import { useDeleteElement } from '@/hooks/useDeleteElement';
import { toast } from 'sonner';
import {
    createAction, type InsertAction
} from '@/types/actions';

// ============================================================================
// Clipboard State (module-level to persist across re-renders)
// ============================================================================
let clipboardOid: string | null = null;
let clipboardJsx: string | null = null;
let clipboardProjectId: string | null = null;

/** Clear clipboard if project has changed (prevents cross-project paste) */
export function validateClipboard(currentProjectId: string | null): void {
    if (clipboardProjectId && clipboardProjectId !== currentProjectId) {
        clipboardOid = null;
        clipboardJsx = null;
        clipboardProjectId = null;
    }
}

/**
 * Global keyboard shortcuts for the editor
 * 
 * Shortcuts:
 * - Ctrl/Cmd + Z: Undo
 * - Ctrl/Cmd + Shift + Z or Ctrl/Cmd + Y: Redo
 * - Escape: Clear selection
 * - Delete/Backspace: Delete selected element
 * - Ctrl/Cmd + C: Copy element
 * - Ctrl/Cmd + V: Paste element
 * - Ctrl/Cmd + D: Duplicate element
 * - Arrow keys: Nudge 1px (Shift for 10px)
 * - ?: Show keyboard shortcuts help
 */
export function useEditorShortcuts() {
    const {
        historyManager,
        elementsManager,
        actionManager,
        frameManager,
        codeManager,
        selectionManager
    } = useEditorEngine();
    const editorEngineRef = useEditorEngineInstance();
    const { deleteElement } = useDeleteElement();

    const [showHelp, setShowHelp] = useState(false);

    // ========================================================================
    // Helper: Copy element to clipboard
    // ========================================================================
    const copyElement = useCallback(async (oid: string): Promise<boolean> => {
        const filePath = codeManager.getFilePathForOid(oid);
        if (!filePath) {
            toast.error('Could not find element file');
            return false;
        }

        const code = codeManager.getFile(filePath);
        if (!code) {
            toast.error('Could not read file content');
            return false;
        }

        try {
            const { getElementJsx } = await import('@/lib/parser');
            const jsx = getElementJsx(code, oid);

            if (!jsx) {
                toast.error('Could not extract element');
                return false;
            }


            clipboardJsx = jsx;
            clipboardOid = oid;
            clipboardProjectId = editorEngineRef.projectId;
            return true;
        } catch (error) {
            console.error('[Shortcuts] Copy failed:', error);
            toast.error('Copy failed');
            return false;
        }
    }, [codeManager, editorEngineRef]);

    // ========================================================================
    // Helper: Paste element from clipboard
    // ========================================================================
    const pasteElement = useCallback(async (): Promise<boolean> => {
        // Discard clipboard from a different project
        validateClipboard(editorEngineRef.projectId);

        if (!clipboardJsx) {
            toast.error('Nothing to paste');
            return false;
        }

        const selectedOid = selectionManager.firstSelectedOid;
        if (!selectedOid) {
            toast.error('Select a parent element first');
            return false;
        }

        const filePath = codeManager.getFilePathForOid(selectedOid);
        if (!filePath) {
            toast.error('Could not find target file');
            return false;
        }

        const code = codeManager.getFile(filePath);
        if (!code) {
            toast.error('Could not read file content');
            return false;
        }

        try {
            const { getElementPosition, generateOid

            } = await import('@/lib/parser');
            const position = getElementPosition(code, selectedOid);

            if (!position) {
                toast.error('Could not determine insertion position');
                return false;
            }

            // Generate new OID for pasted element
            const newOid = generateOid(filePath, Date.now(), Math.floor(Math.random() * 1000));

            const action = createAction<InsertAction>({
                type: 'insert',
                targetOid: newOid,
                parentOid: position.parentOid,
                insertIndex: position.index + 1, // Insert after current selection
                filePath,
                description: 'Paste element',
                before: null,
                after: { jsx: clipboardJsx, newOid },
            });

            const success = await actionManager.recordAction(action);
            if (success) {
                // Select the newly pasted element
                selectionManager.select(newOid);
            }
            return success;
        } catch (error) {
            console.error('[Shortcuts] Paste failed:', error);
            toast.error('Paste failed');
            return false;
        }
    }, [elementsManager, codeManager, actionManager, selectionManager]);

    // ========================================================================
    // Helper: Duplicate element (copy + paste)
    // ========================================================================
    const duplicateElement = useCallback(async (oid: string): Promise<boolean> => {
        const copied = await copyElement(oid);
        if (!copied) return false;

        return await pasteElement();
    }, [copyElement, pasteElement]);

    // ========================================================================
    // Helper: Nudge element position
    // ========================================================================
    const nudgeElement = useCallback(async (oid: string, direction: string, amount: number) => {
        const preload = frameManager.getPreload();
        if (!preload) {
            console.warn('[Shortcuts] No preload connection');
            return;
        }

        const propMap: Record<string, [string, number]> = {
            'ArrowUp': ['marginTop', -amount],
            'ArrowDown': ['marginTop', amount],
            'ArrowLeft': ['marginLeft', -amount],
            'ArrowRight': ['marginLeft', amount],
        };

        const mapping = propMap[direction];
        if (!mapping) return;

        const [prop, delta] = mapping;

        try {
            // Get current computed value
            const styles = await preload.getComputedStyles(oid);
            const currentValue = styles[prop] || '0px';
            const current = parseInt(currentValue.replace('px', ''), 10) || 0;
            const newValue = `${current + delta}px`;

            // Apply visual update immediately
            await preload.updateStyle(oid, { [prop]: newValue });

            // Note: For production, you'd want to debounce and record a StyleAction here
            // to persist the nudge. For now, this is just a visual preview.
        } catch (error) {
            console.error('[Shortcuts] Nudge failed:', error);
        }
    }, [frameManager]);

    // ========================================================================
    // Main keyboard handler
    // ========================================================================
    const handleKeyDown = useCallback(async (e: KeyboardEvent) => {
        // Don't trigger shortcuts when typing in inputs
        const activeElement = document.activeElement;
        const isTyping = activeElement?.tagName === 'INPUT' ||
            activeElement?.tagName === 'TEXTAREA' ||
            (activeElement as HTMLElement)?.contentEditable === 'true';

        if (isTyping) return;

        const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
        const cmdKey = isMac ? e.metaKey : e.ctrlKey;
        const selectedOid = selectionManager.firstSelectedOid;

        // =====================================================================
        // Undo: Ctrl/Cmd + Z (without Shift)
        // =====================================================================
        if (cmdKey && e.key.toLowerCase() === 'z' && !e.shiftKey) {
            e.preventDefault();
            if (historyManager.canUndo) {
                const description = historyManager.undoDescription;
                historyManager.undo().then((result) => {
                    if (result) toast.info(`Undo: ${description}`, { duration: 2000 });
                });
            } else {
                toast.info('Nothing to undo', { duration: 1500 });
            }
            return;
        }

        // =====================================================================
        // Redo: Ctrl/Cmd + Shift + Z OR Ctrl/Cmd + Y
        // =====================================================================
        if (cmdKey && ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y')) {
            e.preventDefault();
            if (historyManager.canRedo) {
                const description = historyManager.redoDescription;
                historyManager.redo().then((result) => {
                    if (result) toast.info(`Redo: ${description}`, { duration: 2000 });
                });
            } else {
                toast.info('Nothing to redo', { duration: 1500 });
            }
            return;
        }

        // =====================================================================
        // Escape: Clear selection
        // =====================================================================
        if (e.key === 'Escape') {
            selectionManager.clearSelection();
            setShowHelp(false); // Also close help modal
            return;
        }

        // =====================================================================
        // Delete/Backspace: Delete selected element
        // =====================================================================
        if (e.key === 'Delete' || e.key === 'Backspace') {
            if (selectionManager.hasSelection && selectedOid) {
                e.preventDefault();
                deleteElement(selectedOid);
            }
            return;
        }

        // =====================================================================
        // Ctrl+C: Copy element
        // =====================================================================
        if (cmdKey && e.key.toLowerCase() === 'c' && selectedOid) {
            e.preventDefault();
            const success = await copyElement(selectedOid);
            if (success) {
                toast.info('Element copied', { duration: 1500 });
            }
            return;
        }

        // =====================================================================
        // Ctrl+V: Paste element (or let native paste fire for image clipboard)
        // =====================================================================
        if (cmdKey && e.key.toLowerCase() === 'v') {
            if (clipboardJsx) {
                e.preventDefault();
                const success = await pasteElement();
                if (success) {
                    toast.success('Element pasted', { duration: 1500 });
                }
                return;
            }
            // No element in internal clipboard — don't preventDefault so the
            // native paste event fires and Canvas.tsx can handle image paste
            return;
        }

        // =====================================================================
        // Ctrl+D: Duplicate element
        // =====================================================================
        if (cmdKey && e.key.toLowerCase() === 'd' && selectedOid) {
            e.preventDefault();
            const success = await duplicateElement(selectedOid);
            if (success) {
                toast.success('Element duplicated', { duration: 1500 });
            }
            return;
        }

        // =====================================================================
        // Arrow keys: Nudge position
        // =====================================================================
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && selectedOid) {
            e.preventDefault();
            const amount = e.shiftKey ? 10 : 1;
            await nudgeElement(selectedOid, e.key, amount);
            return;
        }

        // =====================================================================
        // ?: Show keyboard shortcuts help
        // =====================================================================
        if (e.key === '?' || (e.shiftKey && e.key === '/')) {
            e.preventDefault();
            setShowHelp(true);
            return;
        }
    }, [
        historyManager,
        elementsManager,
        selectionManager,
        deleteElement,
        copyElement,
        pasteElement,
        duplicateElement,
        nudgeElement
    ]);

    useEffect(() => {
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleKeyDown]);

    return { showHelp, setShowHelp };
}
