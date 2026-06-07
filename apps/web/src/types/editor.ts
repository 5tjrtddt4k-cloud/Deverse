// Editor mode types
export type EditorMode = 'design' | 'interact' | 'code';

// Sidebar selection types
export type SidebarSelection = 'layers' | 'branding' | 'responsive' | 'pages' | 'assets' | 'code' | 'version-control';

// Right panel mode
export type RightPanelMode = 'chat' | 'edit';

// Bottom panel tab
export type BottomPanelTab = 'backend' | 'frontend';

// Canvas tool types
export type CanvasTool = 'pointer' | 'hand' | 'div' | 'text' | 'pencil' | 'rectangle' | 'eraser';

// Canvas image (reference image dropped on canvas)
export interface CanvasImageData {
    id: string;
    filename: string;
    mime_type: string;
    file_size: number;
    x: number;
    y: number;
    width: number;
    height: number;
    url: string;
    created_at: string;
}

// Drawing stroke for sketch layer
export interface DrawingStroke {
    id: string;
    type: 'path' | 'rect' | 'text';
    points?: { x: number; y: number }[];
    bounds?: { x: number; y: number; w: number; h: number };
    text?: string;
    color: string;
    lineWidth: number;
}

// File node for file explorer
export interface FileNode {
    name: string;
    path: string;
    type: 'file' | 'directory';
    size?: number;
    language?: string;
    children?: FileNode[];
    isOpen?: boolean; // UI state only
}

// File content from WebSocket read_file response
export interface FileContent {
    path: string;
    content: string;
    language: string;
    size?: number;
}

// Chat message types
export interface ChatMessage {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp: Date;
    files?: { action: 'created' | 'modified' | 'deleted'; path: string }[];
}

// Project + Deployment wire shapes live in the shared contract.
export type { Project, Deployment } from '@deverse/contracts';

// Element selection for properties panel
export interface SelectedElement {
    id: string;
    tagName: string;
    styles: Record<string, string>;
    position: { x: number; y: number; width: number; height: number };
}
