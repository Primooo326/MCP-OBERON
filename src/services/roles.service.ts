import type { OberonClient } from '../http/oberonClient.js';

export class RolesService {
    constructor(private readonly client: OberonClient) {}

    async listRoles(params: {
        terminoBusqueda?: string;
        clientId?: string;
        cantidad?: number;
        pagina?: number;
        orden?: 'ASC' | 'DESC';
        repositoryId?: string;
    }) {
        const endpoint = params.clientId
            ? `/core/roles/getRolesByClientId/${params.clientId}`
            : '/core/roles';

        const response = await this.client.get(endpoint, {
            params: {
                take: params.cantidad ?? 10,
                term: params.terminoBusqueda,
                page: params.pagina ?? 1,
                order: params.orden ?? 'ASC',
            },
            repositoryId: params.repositoryId,
        });

        const roles: unknown[] = response?.data ?? [];
        return {
            type: 'list' as const,
            data: roles,
            count: roles.length,
            meta: response?.meta ?? {},
        };
    }

    async getRoleById(id: string | number, repositoryId?: string) {
        const response = await this.client.get(`/core/roles/${id}`, {
            repositoryId,
        });
        const raw = response?.data;
        const role = Array.isArray(raw) ? raw[0] ?? null : raw ?? null;

        return {
            type: 'detail' as const,
            data: role,
            meta: { found: Boolean(role), ...(response?.meta ?? {}) },
        };
    }

    async listModulesClients(params: {
        terminoBusqueda?: string;
        cantidad?: number;
        pagina?: number;
        orden?: 'ASC' | 'DESC';
        repositoryId?: string;
    }) {
        const response = await this.client.get('/core/roles/findModulesClients', {
            params: {
                take: params.cantidad ?? 20,
                term: params.terminoBusqueda,
                page: params.pagina ?? 1,
                order: params.orden ?? 'ASC',
            },
            repositoryId: params.repositoryId,
        });

        const modules: unknown[] = response?.data ?? [];
        return {
            type: 'list' as const,
            data: modules,
            count: modules.length,
            meta: response?.meta ?? {},
        };
    }
}
