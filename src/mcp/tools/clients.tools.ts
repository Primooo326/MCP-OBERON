import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ClientsService } from '../../services/clients.service.js';
import {
    detailOutputShape,
    listOutputShape,
    mutationOutputShape,
    paginationInputShape,
    repositoryIdShape,
} from '../schemas.js';
import { registerOberonTool } from '../toolHelpers.js';

export function registerClientsTools(server: McpServer, service: ClientsService): void {
    registerOberonTool(
        server,
        {
            name: 'oberon_clients_list',
            title: 'Listar Clientes',
            description:
                'Lista o busca clientes corporativos registrados en Oberon 360 (/core/clients y /core/clients/search).',
            inputSchema: {
                terminoBusqueda: z
                    .string()
                    .optional()
                    .describe('Texto para buscar por nombre o atributo del cliente.'),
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
        async (args) => service.listClients(args)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_clients_get',
            title: 'Obtener Cliente por ID',
            description: 'Obtiene el detalle y configuración de un cliente específico por ID.',
            inputSchema: {
                id: z.string().min(1).describe('ID del cliente.'),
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
        async ({ id, repositoryId }) => service.getClientById(id, repositoryId)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_clients_locations',
            title: 'Listar Clientes y Sedes Asociadas',
            description:
                'Obtiene el catálogo de clientes junto con sus ubicaciones/sedes configuradas (/core/clients/findAllLocationsClients).',
            inputSchema: {
                terminoBusqueda: z.string().optional().describe('Texto para filtrar clientes/sedes.'),
                cantidad: z.number().int().min(1).max(200).optional(),
                pagina: z.number().int().min(1).optional(),
                orden: z.enum(['ASC', 'DESC']).optional(),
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
        async (args) => service.listClientLocations(args)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_clients_assign_module',
            title: 'Habilitar Módulo para Cliente',
            description:
                'Asigna/habilita un módulo SQL (moduleId) para la operación de un cliente (POST /core/clients/createModuleClient). Retorna moduleProjectClientId para asignarlo luego a roles.',
            inputSchema: {
                clientId: z.string().min(1).describe('ID del cliente.'),
                moduleId: z
                    .union([z.number(), z.string()])
                    .describe('ID numérico SQL (moduleId) retornado al crear la funcionalidad.'),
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
        async (args) => service.assignModuleToClient(args)
    );
}
