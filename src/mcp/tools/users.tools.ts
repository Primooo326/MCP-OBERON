import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { UsersService } from '../../services/users.service.js';
import {
    detailOutputShape,
    listOutputShape,
    mutationOutputShape,
    paginationInputShape,
    repositoryIdShape,
} from '../schemas.js';
import { registerOberonTool } from '../toolHelpers.js';

export function registerUsersTools(server: McpServer, service: UsersService): void {
    registerOberonTool(
        server,
        {
            name: 'oberon_users_list',
            title: 'Listar Usuarios',
            description:
                'Busca y lista usuarios del módulo core (/core/users) filtrando opcionalmente por término (nombre, email, username), clientId o rolId.',
            inputSchema: {
                terminoBusqueda: z
                    .string()
                    .optional()
                    .describe('Texto para buscar por nombre, correo o username.'),
                clientId: z.string().optional().describe('Filtrar por ID de cliente.'),
                rolId: z.string().optional().describe('Filtrar por ID de rol.'),
                ...paginationInputShape,
                ...repositoryIdShape,
            },
            outputSchema: listOutputShape,
            annotations: {
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
            },
        },
        async (args) => service.listUsers(args)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_users_get',
            title: 'Obtener Usuario por ID',
            description:
                'Obtiene el detalle de un usuario del sistema incluyendo rol, zona y sedes asignadas.',
            inputSchema: {
                id: z.string().min(1).describe('ID del usuario.'),
                ...repositoryIdShape,
            },
            outputSchema: detailOutputShape,
            annotations: {
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
            },
        },
        async ({ id, repositoryId }) => service.getUserById(id, repositoryId)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_users_by_role',
            title: 'Obtener Usuarios por Roles',
            description: 'Consulta usuarios que pertenecen a uno o más IDs de rol.',
            inputSchema: {
                roleIds: z
                    .array(z.string().min(1))
                    .min(1)
                    .describe('Lista de IDs de roles a consultar.'),
                ...paginationInputShape,
                cantidad: z.number().int().min(1).max(200).optional().default(20),
                ...repositoryIdShape,
            },
            outputSchema: listOutputShape,
            annotations: {
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
            },
        },
        async (args) => service.getUsersByRole(args)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_users_check_exists',
            title: 'Verificar Existencia de Username',
            description:
                'Comprueba si un username ya se encuentra registrado antes de crear o actualizar un usuario.',
            inputSchema: {
                username: z.string().min(1).describe('Nombre de usuario a verificar.'),
                ...repositoryIdShape,
            },
            outputSchema: detailOutputShape,
            annotations: {
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
            },
        },
        async ({ username, repositoryId }) =>
            service.checkUsernameExists(username, repositoryId)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_users_create',
            title: 'Crear Usuario',
            description:
                'Crea un nuevo usuario en /core/users con su rol y sedes asignadas. Leer skill oberon://skills/crear-usuario antes de ejecutar.',
            inputSchema: {
                name: z.string().min(1).describe('Nombre completo del usuario.'),
                username: z.string().min(1).describe('Nombre de usuario único para login.'),
                email: z.string().email().describe('Correo electrónico del usuario.'),
                rolId: z.number().int().describe('ID numérico del rol a asignar.'),
                locations: z
                    .array(z.string().min(1))
                    .min(1)
                    .describe('Lista de IDs de ubicaciones/sedes a asignar.'),
                numeroIdentificacion: z
                    .string()
                    .optional()
                    .describe('Número de identificación (cédula/documento).'),
                cellphone: z.string().optional().describe('Celular con código de país sin +.'),
                cellphoneEmergency: z.string().optional().describe('Teléfono de emergencia.'),
                observations: z.string().optional().describe('Observaciones adicionales.'),
                watchWord: z.string().optional().describe('Palabra clave de seguridad.'),
                userZoneId: z.number().int().optional().default(1).describe('ID de zona (default 1).'),
                ...repositoryIdShape,
            },
            outputSchema: mutationOutputShape,
            annotations: {
                readOnlyHint: false,
                destructiveHint: false,
                idempotentHint: false,
                openWorldHint: false,
            },
        },
        async (args) => service.createUser(args)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_users_update',
            title: 'Actualizar Usuario',
            description: 'Actualiza datos personales, rol o sedes de un usuario existente.',
            inputSchema: {
                id: z.string().min(1).describe('ID del usuario a actualizar.'),
                name: z.string().optional(),
                username: z.string().optional(),
                email: z.string().email().optional(),
                rolId: z.number().int().optional(),
                locations: z.array(z.string().min(1)).optional(),
                numeroIdentificacion: z.string().optional(),
                cellphone: z.string().optional(),
                cellphoneEmergency: z.string().optional(),
                observations: z.string().optional(),
                watchWord: z.string().optional(),
                userZoneId: z.number().int().optional(),
                ...repositoryIdShape,
            },
            outputSchema: mutationOutputShape,
            annotations: {
                readOnlyHint: false,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
            },
        },
        async ({ id, ...rest }) => service.updateUser(id, rest)
    );
}
