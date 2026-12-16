import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { PermissionsService } from '../../services/permissions.service.js';
import {
    detailOutputShape,
    listOutputShape,
    paginationInputShape,
    repositoryIdShape,
} from '../schemas.js';
import { registerOberonTool } from '../toolHelpers.js';

export function registerPermissionsTools(
    server: McpServer,
    service: PermissionsService
): void {
    registerOberonTool(
        server,
        {
            name: 'oberon_permissions_list',
            title: 'Listar Permisos de Módulo',
            description: 'Busca y lista permisos de módulos configurados en el sistema.',
            inputSchema: {
                terminoBusqueda: z
                    .string()
                    .optional()
                    .describe('Texto para buscar por descripción o código de permiso.'),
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
        async (args) => service.listPermissions(args)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_permissions_get',
            title: 'Obtener Permiso por ID',
            description: 'Consulta el detalle de un permiso específico por su ID.',
            inputSchema: {
                id: z.string().min(1).describe('ID del permiso.'),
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
        async ({ id, repositoryId }) => service.getPermissionById(id, repositoryId)
    );
}
