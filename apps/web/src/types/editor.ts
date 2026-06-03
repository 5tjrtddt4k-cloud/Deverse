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

// Deployment type from API
export interface Deployment {
    id: string;
    environment: 'development' | 'staging' | 'production';
    frontend_url: string;
    backend_url: string;
    custom_domain: string | null;
    ssl_enabled: boolean;
    is_active: boolean;
    created_at: string;
}

// Project type from API
export interface Project {
    id: string;
    name: string;
    description: string;
    project_type: 'full_stack_app' | 'frontend_only' | 'data_visualizer' | 'slides';
    theme_id?: string;
    theme_config?: Record<string, string>;
    repo_url: string;
    status: 'pending' | 'initializing' | 'cloning_repos' | 'creating_containers' | 'installing_dependencies' | 'starting_services' | 'ready' | 'failed' | 'stopped';
    progress: number;
    current_step: string;
    error_message: string | null;
    pod_name: string;
    backend_container_name: string;
    frontend_container_name: string;
    backend_port: number;
    frontend_port: number;
    aws_instance_id: string | null;
    deployments: Deployment[];
    created_at: string;
    updated_at: string;
}

// Element selection for properties panel
export interface SelectedElement {
    id: string;
    tagName: string;
    styles: Record<string, string>;
    position: { x: number; y: number; width: number; height: number };
}
