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
}
