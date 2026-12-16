import type { OberonClient } from '../http/oberonClient.js';

export class ProjectsService {
    constructor(private readonly client: OberonClient) {}

    async listProjects(params: {
        paginado?: boolean;
        terminoBusqueda?: string;
        cantidad?: number;
        pagina?: number;
        orden?: 'ASC' | 'DESC';
        repositoryId?: string;
    }) {
        if (params.paginado) {
            const response = await this.client.get('/core/projects', {
                params: {
                    term: params.terminoBusqueda,
                    take: params.cantidad ?? 20,
                    page: params.pagina ?? 1,
                    order: params.orden ?? 'ASC',
                },
                repositoryId: params.repositoryId,
            });
            const data = response?.data ?? [];
            return {
                type: 'list' as const,
                data,
                count: Array.isArray(data) ? data.length : 0,
                meta: response?.meta ?? {},
            };
        }

        const response = await this.client.get('/core/projects/findAllProject', {
            repositoryId: params.repositoryId,
        });
        let projects: any[] = response?.data ?? [];
        if (params.terminoBusqueda) {
            const term = params.terminoBusqueda.toLowerCase();
            projects = projects.filter((p) =>
                `${p?.name ?? ''} ${p?.label ?? ''} ${p?.description ?? ''}`
                    .toLowerCase()
                    .includes(term)
            );
        }

        return {
            type: 'list' as const,
            data: projects,
            count: projects.length,
            meta: response?.meta ?? {},
        };
    }

    async getProjectSegments(projectId: string, repositoryId?: string) {
        const response = await this.client.get(`/core/projects/findAllSegments/${projectId}`, {
            repositoryId,
        });
        const data = response?.data ?? [];
        return {
            type: 'list' as const,
            data,
            count: Array.isArray(data) ? data.length : 0,
            meta: { projectId },
        };
    }

    async listProjectTypes(repositoryId?: string) {
        const response = await this.client.get('/core/projects/projectsTypes', {
            repositoryId,
        });
        const data = response?.data ?? [];
        return {
            type: 'list' as const,
            data,
            count: Array.isArray(data) ? data.length : 0,
            meta: response?.meta ?? {},
        };
    }

    async createProject(params: {
        name: string;
        projectTypeId?: string;
        description?: string;
        logo?: string;
        repositoryId?: string;
    }) {
        const body: Record<string, unknown> = {
            name: params.name.trim(),
            ...(params.projectTypeId ? { projectTypeId: params.projectTypeId } : {}),
            ...(params.description !== undefined ? { description: params.description } : {}),
            ...(params.logo !== undefined ? { logo: params.logo } : {}),
        };

        const response = await this.client.post('/core/projects', body, {
            repositoryId: params.repositoryId,
        });
        const created = response?.data ?? response ?? null;

        return {
            type: 'create' as const,
            success: true,
            data: created,
            message: `Proyecto "${params.name}" creado exitosamente.`,
        };
    }

    async createSegment(params: {
        projectId: number | string;
        name: string;
        icon?: string;
        path?: string;
        repositoryId?: string;
    }) {
        const numericProjectId = Number(params.projectId);
        if (!Number.isFinite(numericProjectId)) {
            throw new Error(`projectId debe ser numérico (recibido: "${params.projectId}").`);
        }

        const body: Record<string, unknown> = {
            projectId: numericProjectId,
            name: params.name.trim(),
            ...(params.icon ? { icon: params.icon } : {}),
            ...(params.path ? { path: params.path } : {}),
        };

        const response = await this.client.post('/core/projects/createSegment', body, {
            repositoryId: params.repositoryId,
        });
        const created = response?.data ?? response ?? null;

        return {
            type: 'create' as const,
            success: true,
            data: created,
            message: `Segmento "${params.name}" creado exitosamente en el proyecto ${numericProjectId}.`,
        };
    }
}
