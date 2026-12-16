import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { FunctionalitiesService } from '../../services/functionalities.service.js';
import {
    detailOutputShape,
    listOutputShape,
    mutationOutputShape,
    paginationInputShape,
    repositoryIdShape,
} from '../schemas.js';
import { registerOberonTool } from '../toolHelpers.js';

export function registerFunctionalitiesTools(
    server: McpServer,
    service: FunctionalitiesService
): void {
    registerOberonTool(
        server,
        {
            name: 'oberon_functionalities_list',
            title: 'Listar Funcionalidades',
            description:
                'Busca y lista definiciones de funcionalidades/módulos dinámicos usando filtros JSON. Soporta exportación a Excel (SAS URL en Azure Blob Storage).',
            inputSchema: {
                filtro: z
                    .record(z.string(), z.any())
                    .optional()
                    .default({})
                    .describe(
                        'Objeto de filtro JSON. Ej: { "$and": [{ "moduleType": { "equals": 2 } }, { "name": { "contains": "Reporte" } }] }'
                    ),
                ...paginationInputShape,
                orden: z.enum(['ASC', 'DESC']).optional().default('DESC'),
                exportToExcel: z
                    .boolean()
                    .optional()
                    .default(false)
                    .describe('Si true, genera un Excel en Azure Blob Storage y retorna excelUrl.'),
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
        async (args) => service.listFunctionalities(args)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_functionalities_find_by_name',
            title: 'Buscar Funcionalidad por Nombre',
            description:
                'Busca y devuelve la definición (incluyendo _id y parametros) de una funcionalidad por coincidencia de nombre.',
            inputSchema: {
                nombre: z
                    .string()
                    .min(1)
                    .describe('Nombre o parte del nombre de la funcionalidad a buscar.'),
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
        async ({ nombre, repositoryId }) =>
            service.findFunctionalityByName(nombre, repositoryId)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_records_search',
            title: 'Buscar Registros de Funcionalidad',
            description:
                'Consulta registros de una funcionalidad usando su _id. Pasa un filtro plano por TÍTULOS de campos (o columnId); soporta fechas nativas (between, gte, lte) y exportación a Excel en Azure Blob.',
            inputSchema: {
                idFuncionalidad: z
                    .string()
                    .min(1)
                    .describe('ID exacto (_id) de la funcionalidad.'),
                filtro: z
                    .record(z.string(), z.any())
                    .optional()
                    .describe(
                        'Objeto plano usando títulos de campos como claves (no envolver en filters.columns).'
                    ),
                operador: z
                    .enum(['AND', 'OR'])
                    .optional()
                    .describe('Operador lógico superior entre condiciones (por defecto AND).'),
                ...paginationInputShape,
                cantidad: z.number().int().min(1).max(200).optional().default(10),
                orden: z.enum(['ASC', 'DESC']).optional().default('DESC'),
                discriminatedLocation: z.boolean().optional().default(false),
                includeInactive: z.boolean().optional(),
                exportToExcel: z
                    .boolean()
                    .optional()
                    .default(false)
                    .describe('Si true, genera Excel con títulos de columnas y retorna SAS URL.'),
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
        async (args) => service.searchRecords(args)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_records_get',
            title: 'Obtener Registro por ID',
            description:
                'Obtiene el detalle completo de un único registro dentro de una funcionalidad.',
            inputSchema: {
                idFuncionalidad: z.string().min(1).describe('ID (_id) de la funcionalidad.'),
                itemId: z.string().min(1).describe('ID (_id) del registro específico.'),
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
        async ({ idFuncionalidad, itemId, repositoryId }) =>
            service.getRecordById(idFuncionalidad, itemId, repositoryId)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_records_hierarchy',
            title: 'Obtener Jerarquía de Registro',
            description:
                'Obtiene el resumen jerárquico (registros padre/hijos relacionados) de un registro de funcionalidad.',
            inputSchema: {
                idFuncionalidad: z.string().min(1).describe('ID (_id) de la funcionalidad.'),
                itemId: z.string().min(1).describe('ID (_id) del registro.'),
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
        async ({ idFuncionalidad, itemId, repositoryId }) =>
            service.getRecordHierarchy(idFuncionalidad, itemId, repositoryId)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_records_group_summary',
            title: 'Agrupar Registros de Funcionalidad',
            description:
                'Agrupa y resume registros por un campo (título o columnId) devolviendo grupos y conteos sin descargar todas las filas.',
            inputSchema: {
                idFuncionalidad: z.string().min(1).describe('ID (_id) de la funcionalidad.'),
                groupBy: z
                    .string()
                    .min(1)
                    .describe('Título del campo o columnId por el cual agrupar.'),
                filtro: z.record(z.string(), z.any()).optional(),
                operador: z.enum(['AND', 'OR']).optional(),
                groupTake: z.number().int().min(1).max(100).optional(),
                groupOrder: z.enum(['ASC', 'DESC']).optional(),
                maxGroups: z.number().int().min(1).max(200).optional(),
                discriminatedLocation: z.boolean().optional().default(false),
                includeInactive: z.boolean().optional(),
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
        async (args) => service.groupRecordsSummary(args)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_records_group_items',
            title: 'Listar Registros de un Grupo',
            description:
                'Lista los registros paginados pertenecientes a un grupo específico obtenido con oberon_records_group_summary.',
            inputSchema: {
                idFuncionalidad: z.string().min(1).describe('ID (_id) de la funcionalidad.'),
                groupBy: z.string().min(1).describe('Título del campo o columnId de agrupación.'),
                groupKey: z.string().describe('Clave exacta del grupo a consultar.'),
                groupTerm: z.string().optional().describe('Término de búsqueda dentro del grupo.'),
                filtro: z.record(z.string(), z.any()).optional(),
                operador: z.enum(['AND', 'OR']).optional(),
                ...paginationInputShape,
                orden: z.enum(['ASC', 'DESC']).optional().default('DESC'),
                discriminatedLocation: z.boolean().optional().default(false),
                includeInactive: z.boolean().optional(),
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
        async (args) => service.groupRecordsItems(args)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_records_create',
            title: 'Crear Registro en Funcionalidad',
            description:
                'Crea un nuevo registro en una funcionalidad dinámica. Acepta claves por título de campo o columnId.',
            inputSchema: {
                idFuncionalidad: z.string().min(1).describe('ID (_id) de la funcionalidad.'),
                datos: z
                    .record(z.string(), z.any())
                    .describe('Objeto clave-valor con los campos del registro a crear.'),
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
        async ({ idFuncionalidad, datos, repositoryId }) =>
            service.createRecord(idFuncionalidad, datos, repositoryId)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_records_update',
            title: 'Actualizar Registro en Funcionalidad',
            description:
                'Actualiza campos de un registro existente dentro de una funcionalidad dinámica.',
            inputSchema: {
                idFuncionalidad: z.string().min(1).describe('ID (_id) de la funcionalidad.'),
                itemId: z.string().min(1).describe('ID (_id) del registro a actualizar.'),
                datos: z
                    .record(z.string(), z.any())
                    .describe('Campos a actualizar (por título de campo o columnId).'),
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
        async ({ idFuncionalidad, itemId, datos, repositoryId }) =>
            service.updateRecord(idFuncionalidad, itemId, datos, repositoryId)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_records_module_users',
            title: 'Listar Usuarios Distintos de un Campo',
            description:
                'Devuelve los usuarios distintos referenciados en un campo de usuario dentro de una funcionalidad.',
            inputSchema: {
                idFuncionalidad: z.string().min(1).describe('ID (_id) de la funcionalidad.'),
                field: z
                    .string()
                    .min(1)
                    .describe('Título del campo o columnId del campo de usuario.'),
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
        async ({ idFuncionalidad, field, repositoryId }) =>
            service.getModuleUsers(idFuncionalidad, field, repositoryId)
    );
}
