import axiosInstance from '@/libs/axios';

// Types matching backend response
export interface EditorFrame {
    id: string;
    name: string;
    width: number;
    height: number;
    x: number;
    y: number;
    order: number;
    created_at?: string;
    updated_at?: string;
}

export interface EditorConfig {
    id: string;
    zoom: number;
    pan_x: number;
    pan_y: number;
    background_color: string;
    selected_frame_id: string | null;
    frames: EditorFrame[];
    created_at?: string;
    updated_at?: string;
}

export interface CreateFrameInput {
    name: string;
    width: number;
    height: number;
    x: number;
    y: number;
}

export interface UpdateFrameInput {
    name?: string;
    width?: number;
    height?: number;
    x?: number;
    y?: number;
}

export interface UpdateConfigInput {
    zoom?: number;
    pan_x?: number;
    pan_y?: number;
    background_color?: string;
    selected_frame_id?: string | null;
}

// API Functions

/**
 * Get editor config with all frames for a project
 */
export async function getEditorConfig(projectId: string): Promise<EditorConfig | null> {
    try {
        const response = await axiosInstance.get(`/api/projects/${projectId}/editor-config/`);
        return response.data;
    } catch (error) {
        console.error('Failed to get editor config:', error);
        return null;
    }
}

/**
 * Update editor config (zoom, pan, background, selected frame)
 */
export async function updateEditorConfig(
    projectId: string,
    data: UpdateConfigInput
): Promise<EditorConfig | null> {
    try {
        const response = await axiosInstance.patch(`/api/projects/${projectId}/editor-config/`, data);
        return response.data;
    } catch (error) {
        console.error('Failed to update editor config:', error);
        return null;
    }
}

/**
 * Create a new frame
 */
export async function createFrame(
    projectId: string,
    frame: CreateFrameInput
): Promise<EditorFrame | null> {
    try {
        const response = await axiosInstance.post(
            `/api/projects/${projectId}/editor-config/frames/`,
            frame
        );
        return response.data;
    } catch (error) {
        console.error('Failed to create frame:', error);
        return null;
    }
}

/**
 * Update a frame (position, dimensions, name)
 */
export async function updateFrame(
    projectId: string,
    frameId: string,
    data: UpdateFrameInput
): Promise<EditorFrame | null> {
    try {
        const response = await axiosInstance.patch(
            `/api/projects/${projectId}/editor-config/frames/${frameId}/`,
            data
        );
        return response.data;
    } catch (error) {
        console.error('Failed to update frame:', error);
        return null;
    }
}

/**
 * Delete a frame
 */
export async function deleteFrame(projectId: string, frameId: string): Promise<boolean> {
    try {
        await axiosInstance.delete(
            `/api/projects/${projectId}/editor-config/frames/${frameId}/`
        );
        return true;
    } catch (error) {
        console.error('Failed to delete frame:', error);
        return false;
    }
}

/**
 * Bulk update multiple frames (useful for batch position updates)
 */
export async function bulkUpdateFrames(
    projectId: string,
    frames: Array<{ id: string } & UpdateFrameInput>
): Promise<EditorFrame[] | null> {
    try {
        const response = await axiosInstance.post(
            `/api/projects/${projectId}/editor-config/frames/bulk_update/`,
            { frames }
        );
        return response.data.frames;
    } catch (error) {
        console.error('Failed to bulk update frames:', error);
        return null;
    }
}
