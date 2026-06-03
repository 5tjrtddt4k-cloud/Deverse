import { useCallback } from 'react';
import { useEditorEngine } from '@/stores';
import { createAction, DeleteAction } from '@/types/actions';

export function useDeleteElement() {
    const { elementsManager, actionManager, frameManager, codeManager, selectionManager } = useEditorEngine();

    const deleteElement = useCallback(async (oid: string) => {
        const preload = frameManager.getPreload();
        if (!preload) return;

        // Soft delete for immediate feedback
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (preload as any).softDeleteElement?.(oid);

        // Get element info for action
        const filePath = codeManager.getFilePathForOid(oid);
        if (!filePath) return;

        const code = codeManager.getFile(filePath);
        if (!code) return;

        // Dynamic import to avoid circular dependencies if any, or just standard import
        const { getElementJsx, getElementPosition } = await import('@/lib/parser');
        const savedJsx = getElementJsx(code, oid);
        const position = getElementPosition(code, oid);

        if (!savedJsx || !position) return;

        // Create delete action
        const action = createAction<DeleteAction>({
            type: 'delete',
            targetOid: oid,
            filePath,
            description: 'Delete element',
            before: {
                jsx: savedJsx,
                parentOid: position.parentOid,
                index: position.index
            },
            after: null,
        });

        try {
            await actionManager.recordAction(action);
            selectionManager.clearSelection();
        } catch (error) {
            console.error('Delete failed:', error);
            // Restore on failure
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await (preload as any).restoreDeletedElement?.(oid);
        }
    }, [elementsManager, actionManager, frameManager, codeManager, selectionManager]);

    return { deleteElement };
}
