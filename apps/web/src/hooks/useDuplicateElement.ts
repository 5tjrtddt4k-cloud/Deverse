'use client';

import { useCallback } from 'react';
import { useEditorEngine } from '@/stores';
import { createAction, type InsertAction } from '@/types/actions';

export function useDuplicateElement() {
    const { elementsManager, actionManager, codeManager, selectionManager } = useEditorEngine();

    const duplicateElement = useCallback(async (oid: string): Promise<boolean> => {
        const filePath = codeManager.getFilePathForOid(oid);
        if (!filePath) return false;

        const code = codeManager.getFile(filePath);
        if (!code) return false;

        try {
            const { getElementJsx, getElementPosition, generateOid } = await import('@/lib/parser');
            const jsx = getElementJsx(code, oid);
            const position = getElementPosition(code, oid);
            if (!jsx || !position) return false;

            const newOid = generateOid(filePath, Date.now(), Math.floor(Math.random() * 1000));

            const action = createAction<InsertAction>({
                type: 'insert',
                targetOid: newOid,
                parentOid: position.parentOid,
                insertIndex: position.index + 1,
                filePath,
                description: 'Duplicate element',
                before: null,
                after: { jsx, newOid },
            });

            const success = await actionManager.recordAction(action);
            if (success) selectionManager.select(newOid);
            return success;
        } catch (error) {
            console.error('[DuplicateElement] Failed:', error);
            return false;
        }
    }, [codeManager, actionManager, selectionManager]);

    return { duplicateElement };
}
