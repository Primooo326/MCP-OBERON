import type { OberonClient } from '../http/oberonClient.js';

export interface CreateUserInput {
    name: string;
    username: string;
    email: string;
    rolId: number;
    numeroIdentificacion?: string;
    cellphone?: string;
    cellphoneEmergency?: string;
    observations?: string;
    watchWord?: string;
    userZoneId?: number;
    locations: string[];
    repositoryId?: string;
}

export interface UpdateUserInput {
    name?: string;
    username?: string;
    email?: string;
    rolId?: number;
    numeroIdentificacion?: string;
    cellphone?: string;
    cellphoneEmergency?: string;
    observations?: string;
    watchWord?: string;
    userZoneId?: number;
    locations?: string[];
    repositoryId?: string;
}

export class UsersService {
    constructor(private readonly client: OberonClient) {}

    async listUsers(params: {
        terminoBusqueda?: string;
        clientId?: string;
        rolId?: string;
        cantidad?: number;
        pagina?: number;
        orden?: 'ASC' | 'DESC';
        repositoryId?: string;
    }) {
        const response = await this.client.get('/core/users', {
            params: {
                take: params.cantidad ?? 10,
                term: params.terminoBusqueda,
                page: params.pagina ?? 1,
                order: params.orden ?? 'ASC',
                ...(params.clientId ? { clientId: params.clientId } : {}),
                ...(params.rolId ? { rolId: params.rolId } : {}),
            },
            repositoryId: params.repositoryId,
        });

        const usuarios: unknown[] = response?.data ?? [];
        return {
            type: 'list' as const,
            data: usuarios,
            count: usuarios.length,
            meta: response?.meta ?? {},
        };
    }

    async getUserById(id: string, repositoryId?: string) {
        const response = await this.client.get(`/core/users/${id}`, {
            repositoryId,
        });
        const raw = response?.data;
        const user = Array.isArray(raw) ? raw[0] ?? null : raw ?? null;

        return {
            type: 'detail' as const,
            data: user,
            meta: { found: Boolean(user), ...(response?.meta ?? {}) },
        };
    }

    async getUsersByRole(params: {
        roleIds: string[];
        cantidad?: number;
        pagina?: number;
        orden?: 'ASC' | 'DESC';
        repositoryId?: string;
    }) {
        const response = await this.client.get('/core/users/getUserByRole', {
            params: {
                roleIds: params.roleIds,
                take: params.cantidad ?? 20,
                page: params.pagina ?? 1,
                order: params.orden ?? 'ASC',
            },
            repositoryId: params.repositoryId,
        });

        const usuarios: unknown[] = response?.data ?? [];
        return {
            type: 'list' as const,
            data: usuarios,
            count: usuarios.length,
            meta: response?.meta ?? {},
        };
    }

    async checkUsernameExists(username: string, repositoryId?: string) {
        const response = await this.client.post(
            '/core/users/exists',
            { username },
            { repositoryId }
        );
        const exists =
            typeof response?.data === 'boolean'
                ? response.data
                : Boolean(response?.data?.exists ?? response?.exists ?? response?.data);

        return {
            type: 'detail' as const,
            data: { username, exists, raw: response?.data ?? response },
            meta: { found: exists },
        };
    }

    async createUser(input: CreateUserInput) {
        const body: Record<string, unknown> = {
            rolId: input.rolId,
            userZoneId: input.userZoneId ?? 1,
            name: input.name,
            username: input.username,
            email: input.email,
            locations: input.locations.map((id) => ({ locationId: id })),
        };

        if (input.cellphone !== undefined) body.cellphone = input.cellphone;
        if (input.cellphoneEmergency !== undefined) {
            body.cellphoneEmergency = input.cellphoneEmergency;
        }
        if (input.numeroIdentificacion !== undefined) {
            body.numeroIdentificacion = input.numeroIdentificacion;
        }
        if (input.observations !== undefined) body.observations = input.observations;
        if (input.watchWord !== undefined) body.watchWord = input.watchWord;

        const response = await this.client.post('/core/users', body, {
            repositoryId: input.repositoryId,
        });
        const created = response?.data ?? response ?? null;

        return {
            type: 'create' as const,
            success: true,
            data: created,
            message: created
                ? 'Usuario creado exitosamente.'
                : 'Operación completada (la API no retornó el detalle del usuario).',
        };
    }

    async updateUser(id: string, input: UpdateUserInput) {
        const body: Record<string, unknown> = {};
        if (input.rolId !== undefined) body.rolId = input.rolId;
        if (input.userZoneId !== undefined) body.userZoneId = input.userZoneId;
        if (input.name !== undefined) body.name = input.name;
        if (input.username !== undefined) body.username = input.username;
        if (input.email !== undefined) body.email = input.email;
        if (input.cellphone !== undefined) body.cellphone = input.cellphone;
        if (input.cellphoneEmergency !== undefined) {
            body.cellphoneEmergency = input.cellphoneEmergency;
        }
        if (input.numeroIdentificacion !== undefined) {
            body.numeroIdentificacion = input.numeroIdentificacion;
        }
        if (input.observations !== undefined) body.observations = input.observations;
        if (input.watchWord !== undefined) body.watchWord = input.watchWord;
        if (input.locations !== undefined) {
            body.locations = input.locations.map((locId) => ({ locationId: locId }));
        }

        const response = await this.client.put(`/core/users/${id}`, body, {
            repositoryId: input.repositoryId,
        });

        return {
            type: 'update' as const,
            success: true,
            data: response?.data ?? response ?? null,
            message: 'Usuario actualizado exitosamente.',
        };
    }
}
