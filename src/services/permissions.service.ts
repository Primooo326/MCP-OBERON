import type { OberonClient } from '../http/oberonClient.js';

export class PermissionsService {
    constructor(private readonly client: OberonClient) {}

    async listPermissions(params: {
        terminoBusqueda?: string;
        cantidad?: number;
        pagina?: number;
        orden?: 'ASC' | 'DESC';
        repositoryId?: string;
    }) {
        const response = await this.client.get('/core/module-permissions', {
            params: {
                take: params.cantidad ?? 10,
                term: params.terminoBusqueda,
                page: params.pagina ?? 1,
                order: params.orden ?? 'ASC',
            },
            repositoryId: params.repositoryId,
        });

        const permissions: unknown[] = response?.data ?? [];
        return {
            type: 'list' as const,
            data: permissions,
            count: permissions.length,
            meta: response?.meta ?? {},
        };
    }

    async getPermissionById(id: string, repositoryId?: string) {
        const response = await this.client.get(`/core/module-permissions/${id}`, {
            repositoryId,
        });
        const raw = response?.data;
        const permission = Array.isArray(raw) ? raw[0] ?? null : raw ?? null;

        return {
            type: 'detail' as const,
            data: permission,
            meta: { found: Boolean(permission), ...(response?.meta ?? {}) },
        };
    }
}
