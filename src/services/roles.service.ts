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

    async assignModuleToRole(params: {
        moduleProjectClientId: number | string;
        roleId: number | string;
        permissionsByRol?: Array<{ permissionModuleId: number; moduleRoleId?: number }>;
        repositoryId?: string;
    }) {
        const numericModuleProjectClientId = Number(params.moduleProjectClientId);
        const numericRoleId = Number(params.roleId);
        if (!Number.isFinite(numericModuleProjectClientId) || !Number.isFinite(numericRoleId)) {
            throw new Error('moduleProjectClientId y roleId deben ser numéricos.');
        }

        const body: Record<string, unknown> = {
            moduleProjectClientId: numericModuleProjectClientId,
            roleId: numericRoleId,
            ...(params.permissionsByRol ? { permissionsByRol: params.permissionsByRol } : {}),
        };

        const response = await this.client.post('/core/roles/createModuleRol', body, {
            repositoryId: params.repositoryId,
        });
        const created = response?.data ?? response ?? null;

        return {
            type: 'create' as const,
            success: true,
            data: created,
            message: `Módulo-cliente ${numericModuleProjectClientId} asignado al rol ${numericRoleId}.`,
        };
    }

    async assignPermissionToRole(params: {
        moduleRoleId: number | string;
        permissionModuleId: number | string;
        repositoryId?: string;
    }) {
        const numericModuleRoleId = Number(params.moduleRoleId);
        const numericPermissionId = Number(params.permissionModuleId);
        if (!Number.isFinite(numericModuleRoleId) || !Number.isFinite(numericPermissionId)) {
            throw new Error('moduleRoleId y permissionModuleId deben ser numéricos.');
        }

        const response = await this.client.post(
            '/core/roles/createPermissionByRol',
            {
                moduleRoleId: numericModuleRoleId,
                permissionModuleId: numericPermissionId,
            },
            { repositoryId: params.repositoryId }
        );
        const created = response?.data ?? response ?? null;

        return {
            type: 'create' as const,
            success: true,
            data: created,
            message: `Permiso ${numericPermissionId} asignado a moduleRoleId ${numericModuleRoleId}.`,
        };
    }
}
