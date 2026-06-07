import api from '@/libs/axios';
import type { EditorConfig, EditorFrame, Asset } from '@deverse/contracts';

export interface CreateFrameInput {
    name: string;
    width: number;
    height: number;
    x: number;
    y: number;
}
export type UpdateFrameInput = Partial<CreateFrameInput>;

export interface UpdateConfigInput {
    zoom?: number;
    pan_x?: number;
    pan_y?: number;
    background_color?: string;
    selected_frame_id?: string | null;
}

const base = (id: string) => `/api/projects/${id}`;

export class EditorApi {
    // ── editor config ──────────────────────────────────────────────
    getConfig(projectId: string): Promise<EditorConfig> {
        return api.get(`${base(projectId)}/editor-config/`).then((r) => r.data);
    }

    updateConfig(projectId: string, data: UpdateConfigInput): Promise<EditorConfig> {
        return api.patch(`${base(projectId)}/editor-config/`, data).then((r) => r.data);
    }

    // ── frames ─────────────────────────────────────────────────────
    createFrame(projectId: string, frame: CreateFrameInput): Promise<EditorFrame> {
        return api.post(`${base(projectId)}/editor-config/frames/`, frame).then((r) => r.data);
    }

    updateFrame(projectId: string, frameId: string, data: UpdateFrameInput): Promise<EditorFrame> {
        return api
            .patch(`${base(projectId)}/editor-config/frames/${frameId}/`, data)
            .then((r) => r.data);
    }

    deleteFrame(projectId: string, frameId: string): Promise<void> {
        return api.delete(`${base(projectId)}/editor-config/frames/${frameId}/`).then(() => undefined);
    }

    bulkUpdateFrames(
        projectId: string,
        frames: Array<{ id: string } & UpdateFrameInput>,
    ): Promise<EditorFrame[]> {
        return api
            .post(`${base(projectId)}/editor-config/frames/bulk_update/`, { frames })
            .then((r) => r.data.frames);
    }

    // ── assets ─────────────────────────────────────────────────────
    listAssets(projectId: string): Promise<Asset[]> {
        return api.get(`${base(projectId)}/assets/`).then((r) => r.data);
    }

    uploadAsset(projectId: string, file: File): Promise<Asset> {
        const form = new FormData();
        form.append('file', file);
        return api.post(`${base(projectId)}/assets/`, form).then((r) => r.data);
    }

    deleteAsset(projectId: string, filename: string): Promise<void> {
        return api.delete(`${base(projectId)}/assets/delete/${filename}`).then(() => undefined);
    }
}

export const editorApi = new EditorApi();
