import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { RolesService } from '../../services/roles.service.js';
import {
    detailOutputShape,
    listOutputShape,
    paginationInputShape,
    repositoryIdShape,
} from '../schemas.js';
import { registerOberonTool } from '../toolHelpers.js';

export function registerRolesTools(server: McpServer, service: RolesService): void {
    registerOberonTool(
        server,
        {
            name: 'oberon_roles_list',
            title: 'Listar Roles',
            description:
                'Lista los roles disponibles en Oberon 360. Si se proporciona clientId, filtra los roles del cliente específico.',
            inputSchema: {
                terminoBusqueda: z.string().optional().describe('Texto para buscar por nombre de rol.'),
                clientId: z.string().optional().describe('ID opcional de cliente para filtrar roles.'),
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
        async (args) => service.listRoles(args)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_roles_get',
            title: 'Obtener Rol por ID',
            description: 'Obtiene el detalle de un rol específico y sus configuraciones.',
            inputSchema: {
                id: z.union([z.string(), z.number()]).describe('ID del rol.'),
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
        async ({ id, repositoryId }) => service.getRoleById(id, repositoryId)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_roles_modules',
            title: 'Listar Módulos Autorizados por Cliente',
            description:
                'Lista los módulos autorizados para el cliente/repositorio actual (/core/roles/findModulesClients).',
            inputSchema: {
                terminoBusqueda: z.string().optional().describe('Filtro opcional por nombre.'),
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
        async (args) => service.listModulesClients(args)
    );
}
