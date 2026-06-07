import api from '@/libs/axios';
import type { Project } from '@deverse/contracts';

const base = (id: string) => `/api/projects/${id}`;

export class ProjectsApi {
    list(): Promise<Project[]> {
        return api.get('/api/projects/', { timeout: 10000 }).then((r) => r.data);
    }

    get(id: string): Promise<Project> {
        return api.get(`${base(id)}/`).then((r) => r.data);
    }

    rename(id: string, name: string): Promise<Project> {
        return api.patch(`${base(id)}/`, { name }).then((r) => r.data);
    }

    remove(id: string): Promise<void> {
        return api.delete(`${base(id)}/`).then(() => undefined);
    }

    restartFrontend(id: string): Promise<void> {
        return api.post(`${base(id)}/restart-frontend/`).then(() => undefined);
    }

    wake(id: string): Promise<void> {
        return api.post(`${base(id)}/wake/`).then(() => undefined);
    }

    recreate(id: string): Promise<void> {
        return api.post(`${base(id)}/recreate/`).then(() => undefined);
    }
}

export const projectsApi = new ProjectsApi();
