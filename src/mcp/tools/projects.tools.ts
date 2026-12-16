import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { FunctionalitiesService } from '../../services/functionalities.service.js';
import type { ProjectContextService } from '../../services/projectContext.service.js';
import type { ProjectsService } from '../../services/projects.service.js';
import {
    listOutputShape,
    mutationOutputShape,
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
                'Obtiene el contexto operativo profundo de un proyecto de Oberon 360: paginación completa de módulos, segmentos, grafo relacional, máquina de estados (moduleStates/stateTransitions), automatizaciones/alertas (tokens redactados), conteo opcional de registros y matriz opcional de roles.',
            inputSchema: {
                proyecto: z
                    .string()
                    .min(1)
                    .describe("Nombre o término del proyecto (ej. 'tracking', 'atm')."),
                modulo: z
                    .string()
                    .optional()
                    .describe('Nombre opcional del módulo específico para analizar en detalle.'),
                incluirConteoRegistros: z
                    .boolean()
                    .optional()
                    .default(false)
                    .describe(
                        'Si true, consulta /functionalities/admin/:id/associated-records para mostrar volumen real de registros por módulo.'
                    ),
                incluirPermisos: z
                    .boolean()
                    .optional()
                    .default(false)
                    .describe(
                        'Si true, consulta /core/roles/findModulesClients para incluir matriz de módulos y permisos autorizados.'
                    ),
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
                        'Presenta un resumen de negocio, segmentos/fases operativas, flujo de dependencias, estados/transiciones y automatizaciones activas (si existen), matriz de permisos (si incluirPermisos=true) y un diagrama Mermaid (flowchart TD) basado en modules y edges.',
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

    registerOberonTool(
        server,
        {
            name: 'oberon_projects_types',
            title: 'Listar Tipos de Proyecto',
            description:
                'Obtiene el catálogo de tipos de proyecto disponibles (Web, Móvil, etc.) desde /core/projects/projectsTypes.',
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
        async ({ repositoryId }) => projectsService.listProjectTypes(repositoryId)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_projects_create',
            title: 'Crear Proyecto',
            description:
                'Crea un nuevo proyecto en Oberon 360 (POST /core/projects). Solicita confirmación previa del usuario.',
            inputSchema: {
                name: z.string().min(2).describe('Nombre del proyecto.'),
                projectTypeId: z
                    .string()
                    .optional()
                    .describe('UUID del tipo de proyecto (obtenido con oberon_projects_types).'),
                description: z.string().optional(),
                logo: z.string().optional(),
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
        async (args) => projectsService.createProject(args)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_projects_create_segment',
            title: 'Crear Segmento de Proyecto',
            description:
                'Agrega un nuevo segmento o categoría operativa dentro de un proyecto existente (POST /core/projects/createSegment).',
            inputSchema: {
                projectId: z.union([z.number(), z.string()]).describe('ID numérico del proyecto.'),
                name: z.string().min(2).describe('Nombre del segmento.'),
                icon: z.string().optional(),
                path: z.string().optional(),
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
        async (args) => projectsService.createSegment(args)
    );
}
