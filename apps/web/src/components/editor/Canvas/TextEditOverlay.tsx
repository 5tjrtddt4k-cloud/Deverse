'use client';

/**
 * TextEditOverlay - Inline text editing overlay
 *
 * Observes ElementsManager.textEditState for MobX-based reactivity.
 * Replaces the previous window event bridge pattern.
 *
 * @see execution_table.md Task P.4
 */

import { useCallback, useEffect, useRef } from 'react';
import { observer } from 'mobx-react-lite';
import { useEditorEngine } from '@/stores';
import { createAction, TextAction } from '@/types/actions';

interface TextEditOverlayProps {
    zoom: number;
    panX: number;
    panY: number;
    frameOffset: { x: number; y: number };
}

export const TextEditOverlay = observer(({
    zoom,
    panX,
    panY,
    frameOffset
}: TextEditOverlayProps) => {
    const { actionManager, frameManager, codeManager, elementsManager } = useEditorEngine();
    const inputRef = useRef<HTMLTextAreaElement>(null);

    // Get text edit state from MobX store (replaces window event listener)
    const textEditState = elementsManager.textEditState;

    // Focus input when edit starts
    useEffect(() => {
        if (textEditState?.isEditing && inputRef.current) {
            inputRef.current.focus();
            inputRef.current.select();
        }
    }, [textEditState?.isEditing]);

    const handleSave = useCallback(async () => {
        if (!textEditState || textEditState.text === textEditState.originalText) {
            elementsManager.endTextEdit();
            return;
        }

        const { oid, originalText, text } = textEditState;

        // Get file info
        const filePath = codeManager.getFilePathForOid(oid);
        if (!filePath) {
            elementsManager.endTextEdit();
            return;
        }

        // Create text action
        const action = createAction<TextAction>({
            type: 'text',
            targetOid: oid,
            filePath,
            description: `Edit text`,
            before: { text: originalText },
            after: { text },
        });

        try {
            // CRITICAL: Record action FIRST - the transform has safety guards
            // that will block destructive edits on containers.
            // Only update the DOM preview if the transform succeeds.
            const success = await actionManager.recordAction(action);

            if (success) {
                // Transform succeeded, now safe to update DOM preview
                const preload = frameManager.getPreload();
                if (preload) {
                    await preload.updateTextContent(oid, text);
                }
            } else {
                console.warn('[TextEditOverlay] Text edit was blocked (container protection)');
            }
        } catch (error) {
            console.error('Text edit failed:', error);
        }

        elementsManager.endTextEdit();
    }, [textEditState, codeManager, actionManager, frameManager, elementsManager]);

    const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSave();
        } else if (e.key === 'Escape') {
            elementsManager.endTextEdit();
        }
    }, [handleSave, elementsManager]);

    const handleTextChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
        elementsManager.updateEditText(e.target.value);
    }, [elementsManager]);

    // No edit state = don't render
    if (!textEditState?.isEditing) return null;

    // Transform position from iframe coords to canvas coords
    const left = (textEditState.rect.left + frameOffset.x) * zoom + panX;
    const top = (textEditState.rect.top + frameOffset.y) * zoom + panY;
    const width = textEditState.rect.width * zoom;
    const minHeight = textEditState.rect.height * zoom;

    return (
        <div className="absolute z-50 pointer-events-auto" style={{ left, top }}>
            <textarea
                ref={inputRef}
                value={textEditState.text}
                onChange={handleTextChange}
                onBlur={handleSave}
                onKeyDown={handleKeyDown}
                className="p-0 border-2 border-blue-500 rounded outline-none resize-none overflow-hidden bg-transparent"
                style={{
                    width: Math.max(width, 50),
                    minHeight,
                    height: 'auto',
                    fontSize: `calc(${textEditState.styles.fontSize} * ${zoom})`,
                    fontWeight: textEditState.styles.fontWeight,
                    fontFamily: textEditState.styles.fontFamily,
                    color: textEditState.styles.color,
                    textAlign: textEditState.styles.textAlign,
                    lineHeight: textEditState.styles.lineHeight,
                    backgroundColor: 'white',
                }}
            />
            <div className="absolute top-full left-0 bg-blue-500 text-white text-xs px-1 rounded mt-1 whitespace-nowrap z-50">
                Enter to save, Shift+Enter for newline, Esc to cancel
            </div>
        </div>
    );
});

export default TextEditOverlay;
