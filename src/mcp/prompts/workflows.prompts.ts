import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

export function registerWorkflowPrompts(server: McpServer): void {
    server.registerPrompt(
        'create_user_workflow',
        {
            title: 'Flujo de Creación de Usuario',
            description:
                'Guía paso a paso para crear un nuevo usuario validando rol, sedes y disponibilidad del username.',
        },
        () => ({
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: [
                            'Necesito crear un nuevo usuario en Oberon 360.',
                            '1. Lee el recurso `oberon://skills/crear-usuario`.',
                            '2. Usa `oberon_roles_list` para consultar los roles disponibles.',
                            '3. Usa `oberon_clients_locations` (o `oberon_locations_allowed`) para obtener los IDs de ubicación.',
                            '4. Valida el username con `oberon_users_check_exists`.',
                            '5. Solicita confirmación final de todos los datos antes de invocar `oberon_users_create`.',
                        ].join('\n'),
                    },
                },
            ],
        })
    );

    server.registerPrompt(
        'query_functionality_records',
        {
            title: 'Consulta de Registros de Funcionalidad',
            description:
                'Orquesta el descubrimiento de esquema, lectura de guía de filtros, consulta/agrupación y exportación Excel opcional.',
            argsSchema: {
                funcionalidad: z
                    .string()
                    .describe('Nombre aproximado de la funcionalidad a consultar.'),
                objetivo: z
                    .string()
                    .describe('Pregunta o criterio de búsqueda/agrupación que requiere el usuario.'),
            },
        },
        ({ funcionalidad, objetivo }) => ({
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: [
                            `Objetivo sobre "${funcionalidad}": ${objetivo}`,
                            'Sigue este protocolo:',
                            `1. Llama a \`oberon_functionalities_find_by_name\` con nombre "${funcionalidad}".`,
                            '2. Lee el recurso `oberon://guides/advanced-filters`.',
                            '3. Si necesitas conteos o resúmenes por categoría, usa `oberon_records_group_summary`. Para registros detallados usa `oberon_records_search` con filtro plano por título de campo.',
                            '4. Si el resultado supera 20 filas o se pide reporte, activa `exportToExcel: true` y comparte `excelUrl`.',
                        ].join('\n'),
                    },
                },
            ],
        })
    );

    server.registerPrompt(
        'analyze_project_architecture',
        {
            title: 'Análisis Profundo de Arquitectura de Proyecto',
            description:
                'Analiza módulos, segmentos, grafo de dependencias, máquinas de estados, automatizaciones, conteo de registros y matriz de roles de un proyecto de Oberon 360 con diagrama Mermaid.',
            argsSchema: {
                proyecto: z.string().describe("Nombre del proyecto (ej. 'tracking', 'atm')."),
                modulo: z
                    .string()
                    .optional()
                    .describe('Nombre opcional de un módulo específico para hacer deep-dive.'),
                incluirConteoRegistros: z
                    .boolean()
                    .optional()
                    .default(true)
                    .describe('Consultar volumen real de registros asociados por módulo.'),
                incluirPermisos: z
                    .boolean()
                    .optional()
                    .default(false)
                    .describe('Incluir matriz de módulos autorizados por cliente/rol.'),
            },
        },
        ({ proyecto, modulo, incluirConteoRegistros, incluirPermisos }) => ({
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: [
                            `Analiza a profundidad la arquitectura y reglas operativas del proyecto "${proyecto}"${modulo ? ` con foco en el módulo "${modulo}"` : ''}.`,
                            `1. Ejecuta \`oberon_project_context\` con proyecto="${proyecto}", incluirConteoRegistros=${incluirConteoRegistros ?? true}, incluirPermisos=${incluirPermisos ?? false}${modulo ? ` y modulo="${modulo}"` : ''}.`,
                            '2. Estructura la respuesta en:',
                            '   - Resumen ejecutivo de negocio y segmentos operativos',
                            '   - Módulos activos (tipo, volumen de registros, campos clave y jerarquía padre/hijo)',
                            '   - Flujo de dependencias y relaciones entre módulos',
                            '   - Máquinas de estado (moduleStates / stateTransitions) y automatizaciones/alertas activas',
                            '   - Diagrama `mermaid` (`flowchart TD`) usando los módulos y aristas devueltos.',
                        ].join('\n'),
                    },
                },
            ],
        })
    );

    server.registerPrompt(
        'create_functionality_workflow',
        {
            title: 'Constructor Guiado de Funcionalidad',
            description:
                'Orquesta el diseño, validación dryRun, creación segura y publicación opcional en menú/roles de una funcionalidad dinámica en Oberon 360.',
            argsSchema: {
                nombre: z.string().describe('Nombre deseado para la nueva funcionalidad.'),
                proyecto: z.string().describe('Proyecto destino donde vivirá el módulo.'),
                segmento: z
                    .string()
                    .optional()
                    .describe('Segmento destino dentro del proyecto.'),
                requisitos: z
                    .string()
                    .optional()
                    .describe('Lista de campos/inputs, relaciones o reglas solicitadas por el usuario.'),
            },
        },
        ({ nombre, proyecto, segmento, requisitos }) => ({
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: [
                            `Quiero crear la funcionalidad "${nombre}" en el proyecto "${proyecto}"${segmento ? `, segmento "${segmento}"` : ''}.`,
                            requisitos ? `Requisitos funcionales e inputs: ${requisitos}` : '',
                            'Sigue obligatoriamente este protocolo:',
                            '1. Lee `oberon://skills/crear-funcionalidad` y `oberon://context/functionality-builder-spec`.',
                            '2. Resuelve los IDs reales de proyecto/segmento (`oberon_projects_list`, `oberon_projects_segments`) y de módulos referenciados (`oberon_functionalities_find_by_name`) si hay campos relacionales.',
                            '3. Ejecuta `oberon_functionalities_create` primero con `dryRun: true` y presenta al usuario un resumen claro del esquema, tipos y secciones de formulario.',
                            '4. Solo tras confirmación explícita del usuario ejecuta con `dryRun: false`, verifica el resultado y pregunta si desea habilitarlo en menú/roles (`oberon_clients_assign_module` + `oberon_roles_assign_module`).',
                        ]
                            .filter(Boolean)
                            .join('\n'),
                    },
                },
            ],
        })
    );
}
