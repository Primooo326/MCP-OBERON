import type { OberonClient } from '../http/oberonClient.js';

export class ClientsService {
    constructor(private readonly client: OberonClient) {}

    async listClients(params: {
        terminoBusqueda?: string;
        cantidad?: number;
        pagina?: number;
        orden?: 'ASC' | 'DESC';
        repositoryId?: string;
    }) {
        const endpoint = params.terminoBusqueda ? '/core/clients/search' : '/core/clients';
        const response = await this.client.get(endpoint, {
            params: {
                take: params.cantidad ?? 10,
                term: params.terminoBusqueda,
                page: params.pagina ?? 1,
                order: params.orden ?? 'ASC',
            },
            repositoryId: params.repositoryId,
        });

        const clientes: unknown[] = response?.data ?? [];
        return {
            type: 'list' as const,
            data: clientes,
            count: clientes.length,
            meta: response?.meta ?? {},
        };
    }

    async getClientById(id: string, repositoryId?: string) {
        const response = await this.client.get(`/core/clients/${id}`, {
            repositoryId,
        });
        const raw = response?.data;
        const cliente = Array.isArray(raw) ? raw[0] ?? null : raw ?? null;

        return {
            type: 'detail' as const,
            data: cliente,
            meta: { found: Boolean(cliente), ...(response?.meta ?? {}) },
        };
    }

    async listClientLocations(params: {
        terminoBusqueda?: string;
        cantidad?: number;
        pagina?: number;
        orden?: 'ASC' | 'DESC';
        repositoryId?: string;
    }) {
        const response = await this.client.get('/core/clients/findAllLocationsClients', {
            params: {
                term: params.terminoBusqueda,
                ...(params.cantidad !== undefined ? { take: params.cantidad } : {}),
                ...(params.pagina !== undefined ? { page: params.pagina } : {}),
                ...(params.orden ? { order: params.orden } : {}),
            },
            repositoryId: params.repositoryId,
        });

        const data: unknown[] = response?.data ?? [];
        return {
            type: 'list' as const,
            data,
            count: data.length,
            meta: response?.meta ?? {},
        };
    }

    async assignModuleToClient(params: {
        clientId: string;
        moduleId: number | string;
        repositoryId?: string;
    }) {
        const numericModuleId = Number(params.moduleId);
        if (!Number.isFinite(numericModuleId)) {
            throw new Error(`moduleId debe ser numérico (recibido: "${params.moduleId}").`);
        }

        const response = await this.client.post(
            '/core/clients/createModuleClient',
            {
                clientId: params.clientId,
                moduleId: numericModuleId,
            },
            { repositoryId: params.repositoryId }
        );
        const created = response?.data ?? response ?? null;

        return {
            type: 'create' as const,
            success: true,
            data: created,
            message: `Módulo ${numericModuleId} habilitado para el cliente ${params.clientId}.`,
        };
    }
}
