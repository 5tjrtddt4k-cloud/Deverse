import { makeAutoObservable, runInAction } from 'mobx';
import { makePersistable } from 'mobx-persist-store';
import type { CanvasTool, SelectedElement, CanvasImageData, DrawingStroke } from '@/types/editor';
import type { EditorConfig } from '@deverse/contracts';
import type { RootStore } from './RootStore';
import { editorApi } from '@/lib/api/EditorApi';
import * as canvasApi from '@/libs/canvasApi';

// Preset device sizes
export const PRESET_SIZES = [
    { name: 'Desktop', width: 1440, height: 900, icon: '🖥️' },
    { name: 'Laptop', width: 1280, height: 800, icon: '💻' },
    { name: 'Tablet', width: 768, height: 1024, icon: '📱' },
    { name: 'Mobile', width: 390, height: 844, icon: '📱' },
] as const;

export interface CustomSize {
    id: string;
    name: string;
    width: number;
    height: number;
}

// Preview frame on canvas
export interface PreviewFrame {
    id: string;
    name: string;
    width: number;
    height: number;
    x: number;
    y: number;
}

export class CanvasStore {
    rootStore: RootStore;

    // API state
    projectId: string | null = null;
    isLoading: boolean = false;
    isSynced: boolean = true;

    // Zoom and pan
    zoom: number = 0.65;
    panX: number = 0;
    panY: number = 0;

    // Current tool
    tool: CanvasTool = 'pointer';

    // Selected element
    selectedElement: SelectedElement | null = null;

    // Canvas background
    backgroundColor: string = '#0a0a0a';

    // Preview frames on canvas
    frames: PreviewFrame[] = [];

    // Currently selected frame
    selectedFrameId: string = '';

    // Custom sizes for responsive panel
    customSizes: CustomSize[] = [];

    // Canvas images (reference images dropped on canvas)
    canvasImages: CanvasImageData[] = [];

    // Drawing strokes (sketch layer)
    drawingStrokes: DrawingStroke[] = [];

    // Selected canvas image
    selectedCanvasImageId: string | null = null;

    // Canvas selection (for referencing elements in chat)
    selectedCanvasElements: { type: 'stroke' | 'image'; id: string }[] = [];

    // Debounced save functions (not observable)
    private debouncedSaveConfig: () => void;
    private debouncedSaveFrame: (frameId: string) => void;
    private debouncedSaveCanvasImage: (imageId: string) => void;
    private debouncedSaveStrokes: () => void;

    constructor(rootStore: RootStore) {
        this.rootStore = rootStore;

        // Create debounced save functions before makeAutoObservable
        this.debouncedSaveConfig = this.createDebouncedSaveConfig();
        this.debouncedSaveFrame = this.createDebouncedSaveFrame();
        this.debouncedSaveCanvasImage = this.createDebouncedSaveCanvasImage();
        this.debouncedSaveStrokes = this.createDebouncedSaveStrokes();

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        makeAutoObservable(this, {
            rootStore: false,
        } as any);

        if (typeof window !== 'undefined') {
            makePersistable(this, {
                name: 'CanvasStore',
                properties: ['zoom', 'panX', 'panY', 'customSizes', 'selectedFrameId', 'tool', 'backgroundColor'],
                storage: window.localStorage,
            });
        }
    }

    private createDebouncedSaveConfig(): () => void {
        let timeoutId: NodeJS.Timeout | null = null;
        return () => {
            if (timeoutId) clearTimeout(timeoutId);
            timeoutId = setTimeout(() => this.saveConfigToAPI(), 500);
        };
    }

    private createDebouncedSaveFrame(): (frameId: string) => void {
        let timeoutId: NodeJS.Timeout | null = null;
        return (frameId: string) => {
            if (timeoutId) clearTimeout(timeoutId);
            timeoutId = setTimeout(() => this.saveFrameToAPI(frameId), 500);
        };
    }

    private createDebouncedSaveCanvasImage(): (imageId: string) => void {
        let timeoutId: NodeJS.Timeout | null = null;
        return (imageId: string) => {
            if (timeoutId) clearTimeout(timeoutId);
            timeoutId = setTimeout(() => this.saveCanvasImageToAPI(imageId), 500);
        };
    }

    private createDebouncedSaveStrokes(): () => void {
        let timeoutId: NodeJS.Timeout | null = null;
        return () => {
            if (timeoutId) clearTimeout(timeoutId);
            timeoutId = setTimeout(() => this.saveStrokesToAPI(), 1000);
        };
    }

    // Computed
    get selectedFrame(): PreviewFrame | undefined {
        return this.frames.find(f => f.id === this.selectedFrameId);
    }

    get selectedCanvasImage(): CanvasImageData | undefined {
        return this.canvasImages.find(img => img.id === this.selectedCanvasImageId);
    }

    get isDrawingToolActive(): boolean {
        return this.tool === 'pencil' || this.tool === 'rectangle' || this.tool === 'eraser';
    }

    get canvasSelectionCount(): number {
        return this.selectedCanvasElements.length;
    }

    // ==================== API Integration ====================

    /**
     * Load editor config from API for a project
     */
    async loadFromAPI(projectId: string): Promise<boolean> {
        this.projectId = projectId;
        this.isLoading = true;

        let config: EditorConfig | null = null;
        try {
            config = await editorApi.getConfig(projectId);
        } catch {
            /* keep defaults if the config can't be loaded */
        }

        runInAction(() => {
            if (config) {
                this.zoom = config.zoom;
                this.panX = config.pan_x;
                this.panY = config.pan_y;
                this.backgroundColor = config.background_color;
                this.selectedFrameId = config.selected_frame_id || '';
                this.frames = config.frames.map(f => ({
                    id: f.id,
                    name: f.name,
                    width: f.width,
                    height: f.height,
                    x: f.x,
                    y: f.y,
                }));
                this.isSynced = true;
            } else {
                // Fallback to default if API fails
                this.frames = [
                    { id: 'temp-default', name: 'Desktop', width: 1280, height: 800, x: 0, y: 0 }
                ];
                this.selectedFrameId = ''; // Don't auto-select
            }
            this.isLoading = false;
        });

        // Load canvas images and sketch strokes in parallel
        this.loadCanvasImages(projectId);
        this.loadSketchStrokes(projectId);

        return !!config;
    }

    /**
     * Load canvas images from API
     */
    private async loadCanvasImages(projectId: string): Promise<void> {
        const images = await canvasApi.getCanvasImages(projectId);
        runInAction(() => {
            this.canvasImages = images;
        });
    }

    /**
     * Load sketch strokes from API
     */
    private async loadSketchStrokes(projectId: string): Promise<void> {
        const strokes = await canvasApi.getSketchStrokes(projectId);
        runInAction(() => {
            this.drawingStrokes = strokes;
        });
    }

    /**
     * Save canvas config (zoom, pan, background) to API
     */
    private async saveConfigToAPI(): Promise<void> {
        if (!this.projectId) return;

        this.isSynced = false;
        try {
            await editorApi.updateConfig(this.projectId, {
                zoom: this.zoom,
                pan_x: this.panX,
                pan_y: this.panY,
                background_color: this.backgroundColor,
                selected_frame_id: this.selectedFrameId || null,
            });
        } catch { /* best-effort persistence */ }
        runInAction(() => {
            this.isSynced = true;
        });
    }

    /**
     * Save a single frame to API
     */
    private async saveFrameToAPI(frameId: string): Promise<void> {
        if (!this.projectId) return;

        const frame = this.frames.find(f => f.id === frameId);
        if (!frame || frameId.startsWith('temp-')) return;

        this.isSynced = false;
        try {
            await editorApi.updateFrame(this.projectId, frameId, {
                name: frame.name,
                width: frame.width,
                height: frame.height,
                x: frame.x,
                y: frame.y,
            });
        } catch { /* best-effort persistence */ }
        runInAction(() => {
            this.isSynced = true;
        });
    }

    // ==================== Actions ====================

    setTool(tool: CanvasTool) {
        this.tool = tool;
    }

    zoomIn() {
        this.zoom = Math.min(this.zoom * 1.2, 5);
        this.debouncedSaveConfig();
    }

    zoomOut() {
        this.zoom = Math.max(this.zoom / 1.2, 0.1);
        this.debouncedSaveConfig();
    }

    setZoom(zoom: number) {
        this.zoom = Math.min(Math.max(zoom, 0.1), 5);
        this.debouncedSaveConfig();
    }

    setPan(x: number, y: number) {
        this.panX = x;
        this.panY = y;
        this.debouncedSaveConfig();
    }

    resetView() {
        this.zoom = 0.65;
        this.panX = 0;
        this.panY = 0;
        this.debouncedSaveConfig();
    }

    // Fit all frames in viewport - dynamically calculate zoom and pan
    fitToContent(viewportWidth: number, viewportHeight: number) {
        if (this.frames.length === 0 || viewportWidth === 0 || viewportHeight === 0) {
            this.resetView();
            return;
        }

        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;

        for (const frame of this.frames) {
            const left = frame.x - frame.width / 2;
            const right = frame.x + frame.width / 2;
            const top = frame.y - frame.height / 2 - 60;
            const bottom = frame.y + frame.height / 2 + 30;

            minX = Math.min(minX, left);
            maxX = Math.max(maxX, right);
            minY = Math.min(minY, top);
            maxY = Math.max(maxY, bottom);
        }

        const contentWidth = maxX - minX;
        const contentHeight = maxY - minY;
        const centerX = (minX + maxX) / 2;
        const centerY = (minY + maxY) / 2;

        const zoomToFitWidth = (viewportWidth * 0.85) / contentWidth;
        const zoomToFitHeight = (viewportHeight * 0.85) / contentHeight;
        let optimalZoom = Math.min(zoomToFitWidth, zoomToFitHeight);
        optimalZoom = Math.min(Math.max(optimalZoom, 0.1), 1.0);

        this.zoom = optimalZoom;
        this.panX = -centerX * optimalZoom;
        this.panY = -centerY * optimalZoom;
        this.debouncedSaveConfig();
    }

    selectElement(element: SelectedElement | null) {
        this.selectedElement = element;
    }

    setBackgroundColor(color: string) {
        this.backgroundColor = color;
        this.debouncedSaveConfig();
    }

    // Frame actions
    selectFrame(frameId: string) {
        this.selectedFrameId = frameId;
        this.debouncedSaveConfig();
    }

    async addFrame(name: string, width: number, height: number) {
        const newWidth = Math.round(Math.max(320, Math.min(width, 2560)));
        const newHeight = Math.round(Math.max(320, Math.min(height, 1600)));

        const lastFrame = this.frames[this.frames.length - 1];
        const x = lastFrame
            ? lastFrame.x + (lastFrame.width / 2) + 50 + (newWidth / 2)
            : 0;

        // Create locally first with temp ID for optimistic update
        const tempId = `temp-${crypto.randomUUID()}`;
        const newFrame: PreviewFrame = {
            id: tempId,
            name,
            width: newWidth,
            height: newHeight,
            x,
            y: 0,
        };
        this.frames.push(newFrame);
        this.selectedFrameId = tempId;

        // Pan canvas to show the new frame (center it in viewport)
        // Use the frame's x position to compute pan that brings it into view
        this.panX = -x * this.zoom;
        this.panY = 0;

        // Create on API
        if (this.projectId) {
            let createdFrame = null;
            try {
                createdFrame = await editorApi.createFrame(this.projectId, {
                    name,
                    width: newWidth,
                    height: newHeight,
                    x,
                    y: 0,
                });
            } catch { /* keep the optimistic temp frame on failure */ }

            // Update with real ID from API
            runInAction(() => {
                if (createdFrame) {
                    const frameIndex = this.frames.findIndex(f => f.id === tempId);
                    if (frameIndex !== -1) {
                        this.frames[frameIndex].id = createdFrame.id;
                        if (this.selectedFrameId === tempId) {
                            this.selectedFrameId = createdFrame.id;
                        }
                    }
                }
            });
        }
    }

    async removeFrame(frameId: string) {
        if (this.frames.length <= 1) return;

        // Remove locally first (optimistic)
        this.frames = this.frames.filter(f => f.id !== frameId);
        if (this.selectedFrameId === frameId) {
            this.selectedFrameId = this.frames[0]?.id || '';
        }

        // Delete from API (skip if temp frame)
        if (this.projectId && !frameId.startsWith('temp-')) {
            try {
                await editorApi.deleteFrame(this.projectId, frameId);
            } catch { /* already removed locally */ }
        }
    }

    resizeFrame(frameId: string, width: number, height: number) {
        const frame = this.frames.find(f => f.id === frameId);
        if (frame) {
            frame.width = Math.round(Math.max(320, Math.min(width, 2560)));
            frame.height = Math.round(Math.max(320, Math.min(height, 1600)));
            this.debouncedSaveFrame(frameId);
        }
    }

    setFrameWidth(frameId: string, width: number) {
        const frame = this.frames.find(f => f.id === frameId);
        if (frame) {
            frame.width = Math.round(Math.max(320, Math.min(width, 2560)));
            this.debouncedSaveFrame(frameId);
        }
    }

    setFrameHeight(frameId: string, height: number) {
        const frame = this.frames.find(f => f.id === frameId);
        if (frame) {
            frame.height = Math.round(Math.max(320, Math.min(height, 1600)));
            this.debouncedSaveFrame(frameId);
        }
    }

    moveFrame(frameId: string, x: number, y: number) {
        const frame = this.frames.find(f => f.id === frameId);
        if (frame) {
            frame.x = Math.round(x);
            frame.y = Math.round(y);
            this.debouncedSaveFrame(frameId);
        }
    }

    // Quick resize selected frame
    setSelectedFrameSize(width: number, height: number) {
        if (this.selectedFrame) {
            this.resizeFrame(this.selectedFrameId, width, height);
        }
    }

    // Custom sizes (presets for quick adding)
    addCustomSize(name: string, width: number, height: number) {
        this.customSizes.push({
            id: crypto.randomUUID(),
            name,
            width,
            height,
        });
    }

    removeCustomSize(id: string) {
        this.customSizes = this.customSizes.filter(s => s.id !== id);
    }

    // ==================== Canvas Images ====================

    /**
     * Save a canvas image position/size to API
     */
    private async saveCanvasImageToAPI(imageId: string): Promise<void> {
        if (!this.projectId) return;
        const img = this.canvasImages.find(i => i.id === imageId);
        if (!img) return;

        await canvasApi.updateCanvasImage(this.projectId, imageId, {
            x: img.x, y: img.y, width: img.width, height: img.height,
        });
    }

    /**
     * Save sketch strokes to API
     */
    private async saveStrokesToAPI(): Promise<void> {
        if (!this.projectId) return;
        await canvasApi.saveSketchStrokes(this.projectId, this.drawingStrokes);
    }

    async addCanvasImage(file: File, position: { x: number; y: number }) {
        if (!this.projectId) return;

        // Get natural dimensions from the image
        const dims = await this.getImageDimensions(file);
        const maxWidth = 600;
        const scale = dims.width > maxWidth ? maxWidth / dims.width : 1;
        const width = Math.round(dims.width * scale);
        const height = Math.round(dims.height * scale);

        const result = await canvasApi.uploadCanvasImage(this.projectId, file, {
            x: position.x, y: position.y, width, height,
        });

        if (result) {
            runInAction(() => {
                this.canvasImages.push(result);
                this.selectedCanvasImageId = result.id;
            });
        }
    }

    private getImageDimensions(file: File): Promise<{ width: number; height: number }> {
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                resolve({ width: img.naturalWidth, height: img.naturalHeight });
                URL.revokeObjectURL(img.src);
            };
            img.onerror = () => {
                resolve({ width: 400, height: 300 });
                URL.revokeObjectURL(img.src);
            };
            img.src = URL.createObjectURL(file);
        });
    }

    moveCanvasImage(imageId: string, x: number, y: number) {
        const img = this.canvasImages.find(i => i.id === imageId);
        if (img) {
            img.x = Math.round(x);
            img.y = Math.round(y);
            this.debouncedSaveCanvasImage(imageId);
        }
    }

    resizeCanvasImage(imageId: string, width: number, height: number) {
        const img = this.canvasImages.find(i => i.id === imageId);
        if (img) {
            img.width = Math.round(Math.max(50, width));
            img.height = Math.round(Math.max(50, height));
            this.debouncedSaveCanvasImage(imageId);
        }
    }

    selectCanvasImage(imageId: string | null) {
        this.selectedCanvasImageId = imageId;
        // Deselect frame when selecting canvas image
        if (imageId) {
            this.selectedFrameId = '';
        }
    }

    async removeCanvasImage(imageId: string) {
        if (!this.projectId) return;

        this.canvasImages = this.canvasImages.filter(i => i.id !== imageId);
        if (this.selectedCanvasImageId === imageId) {
            this.selectedCanvasImageId = null;
        }

        await canvasApi.deleteCanvasImage(this.projectId, imageId);
    }

    // ==================== Drawing Strokes ====================

    addStroke(stroke: DrawingStroke) {
        this.drawingStrokes.push(stroke);
        this.debouncedSaveStrokes();
    }

    removeStroke(strokeId: string) {
        this.drawingStrokes = this.drawingStrokes.filter(s => s.id !== strokeId);
        this.debouncedSaveStrokes();
    }

    clearDrawing() {
        this.drawingStrokes = [];
        this.debouncedSaveStrokes();
    }

    undoLastStroke() {
        if (this.drawingStrokes.length > 0) {
            this.drawingStrokes.pop();
            this.debouncedSaveStrokes();
        }
    }

    // ==================== Canvas Selection ====================

    selectCanvasElements(elements: { type: 'stroke' | 'image'; id: string }[]) {
        this.selectedCanvasElements = elements;
    }

    clearCanvasSelection() {
        this.selectedCanvasElements = [];
    }
}
