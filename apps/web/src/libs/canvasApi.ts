import axiosInstance from '@/libs/axios';
import type { CanvasImageData, DrawingStroke } from '@/types/editor';

// ── Canvas Images ──────────────────────────────────────────────

export async function getCanvasImages(projectId: string): Promise<CanvasImageData[]> {
    try {
        const response = await axiosInstance.get(`/api/projects/${projectId}/canvas-images/`);
        return response.data;
    } catch (error) {
        console.error('Failed to get canvas images:', error);
        return [];
    }
}

export async function uploadCanvasImage(
    projectId: string,
    file: File,
    position: { x: number; y: number; width: number; height: number }
): Promise<CanvasImageData | null> {
    try {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('x', String(position.x));
        formData.append('y', String(position.y));
        formData.append('width', String(position.width));
        formData.append('height', String(position.height));

        const response = await axiosInstance.post(
            `/api/projects/${projectId}/canvas-images/`,
            formData,
        );
        return response.data;
    } catch (error) {
        console.error('Failed to upload canvas image:', error);
        return null;
    }
}

export async function updateCanvasImage(
    projectId: string,
    imageId: string,
    data: Partial<{ x: number; y: number; width: number; height: number }>
): Promise<CanvasImageData | null> {
    try {
        const response = await axiosInstance.patch(
            `/api/projects/${projectId}/canvas-images/${imageId}/`,
            data,
        );
        return response.data;
    } catch (error) {
        console.error('Failed to update canvas image:', error);
        return null;
    }
}

export async function deleteCanvasImage(projectId: string, imageId: string): Promise<boolean> {
    try {
        await axiosInstance.delete(`/api/projects/${projectId}/canvas-images/${imageId}/`);
        return true;
    } catch (error) {
        console.error('Failed to delete canvas image:', error);
        return false;
    }
}

// ── Canvas Sketch ──────────────────────────────────────────────

export async function getSketchStrokes(projectId: string): Promise<DrawingStroke[]> {
    try {
        const response = await axiosInstance.get(`/api/projects/${projectId}/sketch/`);
        return response.data.strokes || [];
    } catch (error) {
        console.error('Failed to get sketch strokes:', error);
        return [];
    }
}

export async function saveSketchStrokes(projectId: string, strokes: DrawingStroke[]): Promise<boolean> {
    try {
        await axiosInstance.put(`/api/projects/${projectId}/sketch/`, { strokes });
        return true;
    } catch (error) {
        console.error('Failed to save sketch strokes:', error);
        return false;
    }
}

// ── Sketch Interpretation ──────────────────────────────────────

export async function interpretSketch(
    projectId: string,
    imageBlob: Blob,
    context?: string
): Promise<{ prompt: string; sketch_url: string } | null> {
    try {
        const formData = new FormData();
        formData.append('file', imageBlob, 'sketch.png');
        if (context) formData.append('context', context);

        const response = await axiosInstance.post(
            `/api/agents/projects/${projectId}/interpret-sketch/`,
            formData,
        );
        return response.data;
    } catch (error) {
        console.error('Failed to interpret sketch:', error);
        return null;
    }
}
