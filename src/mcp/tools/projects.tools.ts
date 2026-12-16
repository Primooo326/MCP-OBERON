import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { FunctionalitiesService } from '../../services/functionalities.service.js';
import type { ProjectContextService } from '../../services/projectContext.service.js';
import type { ProjectsService } from '../../services/projects.service.js';
import {
    listOutputShape,
    paginationInputShape,
    projectContextOutputShape,
    repositoryIdShape,
} from '../schemas.js';
import { registerOberonTool } from '../toolHelpers.js';

export function registerProjectsTools(
    server: McpServer,
    projectsService: ProjectsService,
    projectContextService: ProjectContextService,
    functionalitiesService: FunctionalitiesService
): void {
    registerOberonTool(
        server,
        {
            name: 'oberon_project_context',
            title: 'Obtener Contexto y Grafo de Proyecto',
            description:
                'Obtiene el contexto operativo, segmentos, módulos y mapa relacional (nodos y aristas) de un proyecto de Oberon 360 o hace deep-dive de un módulo específico.',
            inputSchema: {
                proyecto: z
                    .string()
                    .min(1)
                    .describe("Nombre o término del proyecto (ej. 'tracking', 'atm')."),
                modulo: z
                    .string()
                    .optional()
                    .describe('Nombre opcional del módulo específico para analizar en detalle.'),
                ...repositoryIdShape,
            },
            outputSchema: projectContextOutputShape,
            annotations: {
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
            },
        },
        async (args) => {
            const data = await projectContextService.getProjectContext(args);
            return {
                type: 'project_context' as const,
                data,
                meta: {
                    instructions:
                        'Presenta un resumen de negocio, segmentos/fases operativas, flujo de dependencias y un diagrama Mermaid (flowchart TD) basado en modules y edges.',
                },
            };
        }
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_projects_list',
            title: 'Listar Proyectos',
            description:
                'Lista los proyectos configurados en Oberon 360 (con soporte multi-tenant y paginación opcional).',
            inputSchema: {
                terminoBusqueda: z.string().optional().describe('Filtro por nombre o descripción.'),
                paginado: z
                    .boolean()
                    .optional()
                    .default(false)
                    .describe('Si true, consulta el endpoint paginado /core/projects.'),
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
        async (args) => projectsService.listProjects(args)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_projects_segments',
            title: 'Listar Segmentos de Proyecto',
            description:
                'Obtiene los segmentos o zonas operativas asociadas a un proyecto específico.',
            inputSchema: {
                projectId: z.string().min(1).describe('ID del proyecto.'),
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
        async ({ projectId, repositoryId }) =>
            projectsService.getProjectSegments(projectId, repositoryId)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_locations_allowed',
            title: 'Listar Sedes Permitidas del Usuario',
            description:
                'Devuelve las ubicaciones/sedes autorizadas para el usuario autenticado en el repositorio actual.',
            inputSchema: {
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
        async ({ repositoryId }) =>
            functionalitiesService.getAllowedLocations(repositoryId)
    );
}
