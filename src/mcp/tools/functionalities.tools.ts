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

    const fieldOptionSchema = z.union([
        z.string(),
        z.object({
            value: z.string().min(1),
            label: z.string().optional(),
        }),
    ]);

    const fieldInputSchema = z
        .object({
            columnId: z.string().optional(),
            titulo: z.string().min(1).describe('Título visible de la columna/campo.'),
            tipo: z
                .string()
                .min(1)
                .describe(
                    'Tipo Oberon 360: text, textarea, number, email, phone, checkbox, date, time, date-time, desplegable-personalizado, desplegable-automatico, file, firma, ubication, icon, users, formula, JOIN, module, geofence, Rol.'
                ),
            obligatorio: z.boolean().optional().default(false),
            minLength: z.union([z.string(), z.number()]).optional(),
            maxLength: z.union([z.string(), z.number()]).optional(),
            icon: z.string().optional(),
            description: z.string().optional(),
            firstValue: z.union([z.string(), z.number(), z.boolean()]).optional(),
            blockEdition: z.boolean().optional(),
            visible: z.boolean().optional(),
            opciones: z.array(fieldOptionSchema).optional(),
            selectedModule: z.string().optional(),
            multiple: z.boolean().optional(),
            viewConfig: z
                .object({
                    tableKeys: z.array(z.string()).optional(),
                    labelKey: z.string().optional(),
                    cardConfig: z.string().optional(),
                })
                .optional(),
            JOINField: z.string().optional(),
            JOINValue: z.string().optional(),
            accept: z.array(z.string()).optional(),
            usersType: z.enum(['list', 'list-multiple', 'automatic']).optional(),
            dateFormat: z.string().optional(),
            chackboxAutomatic: z.boolean().optional(),
            chackboxCaducable: z.boolean().optional(),
            chackboxMayorActual: z.boolean().optional(),
            requireType: z.string().optional(),
            isCurrency: z.boolean().optional(),
            currencyType: z.enum(['COP', 'USD', 'EUR', 'GBP']).optional(),
            wholeRounding: z.boolean().optional(),
            singleField: z.boolean().optional(),
            autoincremental: z.boolean().optional(),
            autoincrementConfig: z
                .object({
                    start: z.number().optional(),
                    step: z.number().optional(),
                })
                .optional(),
            markerColor: z.string().optional(),
            geofence: z.boolean().optional(),
            valueFormula: z.string().optional(),
            rolesDefault: z.string().optional(),
        })
        .passthrough();

    const layoutSectionSchema = z.object({
        title: z.string().min(1),
        showTitle: z.boolean().optional(),
        showBorder: z.boolean().optional(),
        fields: z.array(z.string()).min(1).describe('Títulos o columnId de los campos en la sección.'),
    });

    const moduleStateSchema = z.union([
        z.string().min(1),
        z.object({
            name: z.string().min(1),
            color: z.string().optional(),
        }),
    ]);

    registerOberonTool(
        server,
        {
            name: 'oberon_functionalities_associated_records',
            title: 'Contar Registros Asociados de Funcionalidad',
            description:
                'Consulta cuántos registros existentes tiene una funcionalidad (/functionalities/admin/:id/associated-records) antes de editar o eliminar campos.',
            inputSchema: {
                idFuncionalidad: z.string().min(1).describe('ID (_id) de la funcionalidad.'),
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
        async ({ idFuncionalidad, repositoryId }) =>
            service.getAssociatedRecords(idFuncionalidad, repositoryId)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_functionalities_generate_description',
            title: 'Generar Descripción de Funcionalidad con IA',
            description:
                'Invoca el generador de descripciones de Back_360 (/functionalities/admin/ai/generate-description) para módulos, columnas o proyectos.',
            inputSchema: {
                target: z.enum(['module', 'column', 'project']),
                details: z
                    .record(z.string(), z.any())
                    .describe('Detalles del módulo, columna o proyecto para redactar la descripción.'),
                currentDescription: z.string().optional(),
                ...repositoryIdShape,
            },
            outputSchema: detailOutputShape,
            annotations: {
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: false,
                openWorldHint: false,
            },
        },
        async (args) => service.generateDescription(args)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_functionalities_create',
            title: 'Crear Funcionalidad Dinámica',
            description:
                'Construye y valida el payload completo de CreateFuncDto (parametros IParametro[], FormLayout 12-col, structureLocation, orderAndVisible) y crea la funcionalidad vía POST /functionalities/admin. Soporta dryRun: true para previsualizar antes de crear.',
            inputSchema: {
                name: z.string().min(2).describe('Nombre del módulo (se normaliza a MAYÚSCULAS).'),
                description: z.string().min(5).describe('Descripción funcional del módulo.'),
                proyecto: z.string().optional().describe('Nombre del proyecto destino (o usa projectId).'),
                projectId: z.union([z.string(), z.number()]).optional().describe('ID numérico del proyecto destino.'),
                segmento: z.string().optional().describe('Nombre del segmento destino (o usa segmentId).'),
                segmentId: z.union([z.string(), z.number()]).optional().describe('ID numérico del segmento destino.'),
                moduleType: z
                    .number()
                    .int()
                    .min(1)
                    .max(6)
                    .optional()
                    .default(1)
                    .describe('1: Parametrización, 2: Gestión, 3: Autorización, 4: Power BI, 5: Dashboard, 6: Integración.'),
                available: z.enum(['Web', 'Móvil', 'Web y Móvil']).optional().default('Web'),
                icon: z.string().optional().default('mdi:clipboard-text-outline'),
                discriminatedLocation: z.boolean().optional().default(false),
                inheritParentLocation: z.boolean().optional().default(true),
                onlyForm: z.boolean().optional().default(false),
                hideFromMenu: z.boolean().optional().default(false),
                assignUser: z.boolean().optional().default(false),
                entryAndExitValidation: z.boolean().optional().default(false),
                autoUpdateDependentRecords: z.boolean().optional().default(false),
                versionControl: z.boolean().optional().default(false),
                inputs: z
                    .array(fieldInputSchema)
                    .min(1)
                    .describe('Definición de campos/columnas de la funcionalidad.'),
                secciones: z.array(layoutSectionSchema).optional(),
                moduleStates: z.array(moduleStateSchema).optional(),
                stateTransitions: z.array(z.record(z.string(), z.any())).optional(),
                uniqueIndexes: z
                    .array(
                        z.object({
                            name: z.string().optional(),
                            columns: z.array(z.string()).min(1),
                            status: z.boolean().optional(),
                        })
                    )
                    .optional(),
                selectRoles: z.array(z.string()).optional(),
                dryRun: z
                    .boolean()
                    .optional()
                    .default(false)
                    .describe('Si true, valida y construye el esquema sin crear el módulo en Back_360.'),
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
        async (args) => service.createFunctionality(args as any)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_functionalities_update',
            title: 'Actualizar Esquema de Funcionalidad',
            description:
                'Actualiza de forma segura una funcionalidad existente (PUT /functionalities/admin/:id) haciendo merge con su esquema actual, preservando columnIds y configuración avanzada. Soporta dryRun: true.',
            inputSchema: {
                idFuncionalidad: z.string().min(1).describe('ID (_id) de la funcionalidad a actualizar.'),
                name: z.string().min(2).optional(),
                description: z.string().min(5).optional(),
                icon: z.string().optional(),
                available: z.enum(['Web', 'Móvil', 'Web y Móvil']).optional(),
                discriminatedLocation: z.boolean().optional(),
                inheritParentLocation: z.boolean().optional(),
                onlyForm: z.boolean().optional(),
                hideFromMenu: z.boolean().optional(),
                assignUser: z.boolean().optional(),
                agregarCampos: z.array(fieldInputSchema).optional(),
                actualizarCampos: z
                    .array(fieldInputSchema.partial().extend({ target: z.string().optional() }))
                    .optional(),
                eliminarCampos: z
                    .array(z.string())
                    .optional()
                    .describe('Títulos o columnId de campos a eliminar.'),
                secciones: z.array(layoutSectionSchema).optional(),
                regenerarLayout: z.boolean().optional().default(false),
                moduleStates: z.array(moduleStateSchema).optional(),
                stateTransitions: z.array(z.record(z.string(), z.any())).optional(),
                uniqueIndexes: z
                    .array(
                        z.object({
                            name: z.string().optional(),
                            columns: z.array(z.string()).min(1),
                            status: z.boolean().optional(),
                        })
                    )
                    .optional(),
                selectRoles: z.array(z.string()).optional(),
                forzarCambiosConDatos: z
                    .boolean()
                    .optional()
                    .default(false)
                    .describe(
                        'Requerido en true para eliminar campos o cambiar su tipo cuando el módulo ya tiene registros asociados.'
                    ),
                dryRun: z.boolean().optional().default(false),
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
        async (args) => service.updateFunctionality(args as any)
    );
}
