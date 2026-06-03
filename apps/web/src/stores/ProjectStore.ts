import { makeAutoObservable, runInAction } from 'mobx';
import type { Project, Deployment } from '@/types/editor';
import type { RootStore } from './RootStore';
import axiosInstance from '@/libs/axios';

export interface AssetItem {
    name: string;
    path: string;  // e.g. "/images/hero.png"
    size: number;
    type: string;  // MIME type
}

export interface CssUpdate {
    variable: string;
    value: string;
    import_url?: string;
}

export interface CustomFont {
    filename: string;
    family: string;
    size: number;
    format: string;
}

export class ProjectStore {
    rootStore: RootStore;

    // Current project
    project: Project | null = null;

    // All projects list
    projects: Project[] = [];
    isLoadingProjects: boolean = false;
    projectsError: string | null = null;

    // Loading state
    isLoading: boolean = false;
    error: string | null = null;

    // Container down detection — set by FrameManager when CONNECTION_FAILED
    isContainerDown: boolean = false;
    // Restart grace period — blocks markContainerDown() during intentional server restarts
    private _restartGraceUntil: number = 0;

    // Asset state
    assets: AssetItem[] = [];
    isLoadingAssets: boolean = false;
    isUploadingAsset: boolean = false;

    // Brand Kit: globals.css CSS variables
    cssVariables: Record<string, string> = {};
    darkCssVariables: Record<string, string> = {};
    isLoadingCss: boolean = false;
    isUpdatingCss: boolean = false;

    // Custom uploaded fonts
    customFonts: CustomFont[] = [];
    isLoadingFonts: boolean = false;

    constructor(rootStore: RootStore) {
        this.rootStore = rootStore;
        makeAutoObservable(this);
    }

    // Computed
    get activeDeployment(): Deployment | null {
        return this.project?.deployments.find(d => d.is_active) || null;
    }

    get previewUrl(): string | null {
        return this.activeDeployment?.frontend_url || null;
    }

    get backendUrl(): string | null {
        return this.activeDeployment?.backend_url || null;
    }

    // Actions
    async fetchProject(projectId: string) {
        this.isLoading = true;
        this.error = null;

        try {
            console.log('[ProjectStore] Fetching project:', projectId);
            const response = await axiosInstance.get(`/api/projects/${projectId}/`);
            console.log('[ProjectStore] Response status:', response.status);
            console.log('[ProjectStore] Response data:', response.data);

            runInAction(() => {
                this.project = response.data;
                console.log('[ProjectStore] Project set:', this.project);
                console.log('[ProjectStore] Deployments:', this.project?.deployments);
                console.log('[ProjectStore] Active deployment:', this.activeDeployment);
                console.log('[ProjectStore] Preview URL:', this.previewUrl);
            });
        } catch (err: any) {
            console.error('[ProjectStore] Fetch error:', err);
            runInAction(() => {
                this.error = err.response?.data?.detail || 'Failed to fetch project';
            });
        } finally {
            runInAction(() => {
                this.isLoading = false;
            });
        }
    }

    // Fetch all projects for current user
    async fetchAllProjects() {
        this.isLoadingProjects = true;
        this.projectsError = null;

        try {
            console.log('[ProjectStore] Fetching all projects');
            const response = await axiosInstance.get('/api/projects/', {
                timeout: 10000  // 10 second timeout to prevent infinite hang
            });
            console.log('[ProjectStore] All projects response:', response.data);

            runInAction(() => {
                this.projects = response.data;
            });
        } catch (err: any) {
            console.error('[ProjectStore] Fetch all projects error:', {
                message: err.message,
                code: err.code,
                status: err.response?.status,
                data: err.response?.data
            });
            runInAction(() => {
                if (err.code === 'ECONNABORTED') {
                    this.projectsError = 'Request timed out. Please try again.';
                } else {
                    this.projectsError = err.response?.data?.detail || 'Failed to fetch projects';
                }
            });
        } finally {
            runInAction(() => {
                this.isLoadingProjects = false;
            });
        }
    }

    setProject(project: Project) {
        this.project = project;
    }

    // Delete project
    async deleteProject(projectId: string) {
        try {
            await axiosInstance.delete(`/api/projects/${projectId}/`);

            runInAction(() => {
                this.projects = this.projects.filter(p => p.id !== projectId);
            });
        } catch (err: any) {
            const errorMsg = err.response?.data?.detail || `Delete failed`;
            console.error('Failed to delete project:', err);
            throw new Error(errorMsg);
        }
    }

    // Rename project
    async renameProject(projectId: string, newName: string) {
        try {
            const response = await axiosInstance.patch(`/api/projects/${projectId}/`, { name: newName });

            runInAction(() => {
                const project = this.projects.find(p => p.id === projectId);
                if (project) {
                    project.name = response.data.name;
                }
            });
        } catch (err: any) {
            const errorMsg = err.response?.data?.detail || `Rename failed`;
            console.error('Failed to rename project:', err);
            throw new Error(errorMsg);
        }
    }

    clearProject() {
        this.project = null;
    }

    // ── Asset Management ──────────────────────────────────────────

    async fetchAssets(projectId: string) {
        this.isLoadingAssets = true;
        try {
            const response = await axiosInstance.get(`/api/projects/${projectId}/assets/`);
            runInAction(() => {
                this.assets = response.data;
            });
        } catch (err: any) {
            console.error('[ProjectStore] Fetch assets error:', err);
        } finally {
            runInAction(() => {
                this.isLoadingAssets = false;
            });
        }
    }

    async uploadAsset(projectId: string, file: File): Promise<AssetItem | null> {
        this.isUploadingAsset = true;
        try {
            const formData = new FormData();
            formData.append('file', file);
            const response = await axiosInstance.post(
                `/api/projects/${projectId}/assets/`,
                formData,
                { headers: { 'Content-Type': 'multipart/form-data' } }
            );
            const asset: AssetItem = response.data;
            runInAction(() => {
                this.assets = [...this.assets, asset].sort((a, b) => a.name.localeCompare(b.name));
            });
            return asset;
        } catch (err: any) {
            console.error('[ProjectStore] Upload asset error:', err);
            const msg = err.response?.data?.error || 'Upload failed';
            throw new Error(msg);
        } finally {
            runInAction(() => {
                this.isUploadingAsset = false;
            });
        }
    }

    async deleteAsset(projectId: string, filename: string) {
        try {
            await axiosInstance.delete(`/api/projects/${projectId}/assets/delete/${filename}`);
            runInAction(() => {
                this.assets = this.assets.filter(a => a.name !== filename);
            });
        } catch (err: any) {
            console.error('[ProjectStore] Delete asset error:', err);
            const msg = err.response?.data?.error || 'Delete failed';
            throw new Error(msg);
        }
    }

    getAssetUrl(projectId: string, filename: string): string {
        // Build the full URL for serving asset thumbnails via the backend
        const baseUrl = axiosInstance.defaults.baseURL || '';
        return `${baseUrl}/api/projects/${projectId}/assets/files/${filename}`;
    }

    // ── Brand Kit: globals.css ─────────────────────────────────────

    async fetchGlobalsCss(projectId: string): Promise<void> {
        this.isLoadingCss = true;
        try {
            const response = await axiosInstance.get(`/api/projects/${projectId}/globals-css/`);
            runInAction(() => {
                this.cssVariables = response.data.variables ?? {};
                this.darkCssVariables = response.data.dark_variables ?? {};
            });
        } catch (err: any) {
            console.error('[ProjectStore] fetchGlobalsCss error:', err);
        } finally {
            runInAction(() => {
                this.isLoadingCss = false;
            });
        }
    }

    async updateGlobalsCss(projectId: string, updates: CssUpdate[]): Promise<string[]> {
        this.isUpdatingCss = true;
        try {
            const response = await axiosInstance.patch(
                `/api/projects/${projectId}/globals-css/`,
                { updates },
            );
            // Optimistically reflect changes in local state (backend updates both blocks)
            runInAction(() => {
                updates.forEach(u => {
                    this.cssVariables[u.variable] = u.value;
                    if (u.variable in this.darkCssVariables) {
                        this.darkCssVariables[u.variable] = u.value;
                    }
                });
            });
            return response.data.warnings ?? [];
        } catch (err: any) {
            console.error('[ProjectStore] updateGlobalsCss error:', err);
            throw err;
        } finally {
            runInAction(() => {
                this.isUpdatingCss = false;
            });
        }
    }

    async addCssVariable(projectId: string, variable: string, value: string): Promise<void> {
        const response = await axiosInstance.patch(
            `/api/projects/${projectId}/globals-css/`,
            { action: 'add', variable, value },
        );
        runInAction(() => {
            const name = variable.startsWith('--') ? variable : `--${variable}`;
            this.cssVariables[name] = value;
        });
        return response.data;
    }

    async deleteCssVariable(projectId: string, variable: string): Promise<void> {
        await axiosInstance.patch(
            `/api/projects/${projectId}/globals-css/`,
            { action: 'delete', variable },
        );
        runInAction(() => {
            delete this.cssVariables[variable];
        });
    }

    async uploadFont(
        projectId: string,
        file: File,
        fontFamily: string,
        target: 'sans' | 'mono',
    ): Promise<{ family: string; css_stack: string; variable: string }> {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('font_family', fontFamily);
        formData.append('target', target);
        const response = await axiosInstance.post(
            `/api/projects/${projectId}/fonts/upload/`,
            formData,
            { headers: { 'Content-Type': 'multipart/form-data' } },
        );
        const { variable, css_stack } = response.data;
        runInAction(() => {
            this.cssVariables[variable] = css_stack;
        });
        // Refresh custom fonts list after upload
        this.fetchCustomFonts(projectId);
        return response.data;
    }

    async fetchCustomFonts(projectId: string): Promise<void> {
        this.isLoadingFonts = true;
        try {
            const response = await axiosInstance.get(`/api/projects/${projectId}/fonts/`);
            runInAction(() => {
                this.customFonts = response.data;
            });
        } catch (err: any) {
            console.error('[ProjectStore] fetchCustomFonts error:', err);
        } finally {
            runInAction(() => {
                this.isLoadingFonts = false;
            });
        }
    }

    getFontFileUrl(projectId: string, filename: string): string {
        const baseUrl = axiosInstance.defaults.baseURL || '';
        return `${baseUrl}/api/projects/${projectId}/fonts/files/${filename}`;
    }

    // ── Server Management ────────────────────────────────────────

    async restartFrontendServer(projectId: string): Promise<void> {
        // Set a 30s grace period — during this window, CONNECTION_FAILED errors
        // won't trigger the sleep overlay (the server is intentionally restarting).
        this._restartGraceUntil = Date.now() + 30_000;
        await axiosInstance.post(`/api/projects/${projectId}/restart-frontend/`);
    }

    markContainerDown() {
        // Ignore during intentional restart grace period or while project is still initializing.
        // CONNECTION_FAILED during initialization is just Next.js compiling, not a real outage.
        if (Date.now() < this._restartGraceUntil) return;
        const status = this.project?.status;
        if (status != null && !['ready', 'stopped', 'failed'].includes(status)) return;
        this.isContainerDown = true;
    }

    clearContainerDown() {
        this.isContainerDown = false;
    }

    async wakeProject(projectId: string): Promise<void> {
        await axiosInstance.post(`/api/projects/${projectId}/wake/`);
    }

    async pollUntilReady(projectId: string, onProgress?: (step: string, progress: number) => void): Promise<void> {
        return new Promise((resolve, reject) => {
            const poll = async () => {
                try {
                    const response = await axiosInstance.get(`/api/projects/${projectId}/`);
                    const { status, current_step, progress, error_message } = response.data;

                    runInAction(() => {
                        if (this.project) {
                            this.project.status = status;
                            this.project.current_step = current_step;
                            this.project.progress = progress;
                            this.project.error_message = error_message;
                        }
                    });

                    onProgress?.(current_step, progress);

                    if (status === 'ready') {
                        await this.fetchProject(projectId);
                        resolve();
                    } else if (status === 'failed') {
                        reject(new Error(error_message || 'Project failed to start'));
                    } else {
                        setTimeout(poll, 2000);
                    }
                } catch (err) {
                    reject(err);
                }
            };
            poll();
        });
    }

    async applyGoogleFont(
        projectId: string,
        fontFamily: string,
        cssStack: string,
        importUrl: string,
        target: 'sans' | 'mono',
    ): Promise<void> {
        const variable = target === 'mono' ? '--font-mono' : '--font-sans';
        await this.updateGlobalsCss(projectId, [{
            variable,
            value: cssStack,
            import_url: importUrl,
        }]);
    }
}
