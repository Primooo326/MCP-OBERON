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
            title: 'Análisis de Arquitectura de Proyecto',
            description:
                'Analiza módulos, segmentos y grafo de dependencias de un proyecto de Oberon 360 con diagrama Mermaid.',
            argsSchema: {
                proyecto: z.string().describe("Nombre del proyecto (ej. 'tracking', 'atm')."),
                modulo: z
                    .string()
                    .optional()
                    .describe('Nombre opcional de un módulo específico para hacer deep-dive.'),
            },
        },
        ({ proyecto, modulo }) => ({
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: [
                            `Analiza la arquitectura del proyecto "${proyecto}"${modulo ? ` con foco en el módulo "${modulo}"` : ''}.`,
                            `1. Ejecuta \`oberon_project_context\` con proyecto="${proyecto}"${modulo ? ` y modulo="${modulo}"` : ''}.`,
                            '2. Estructura la respuesta en: Resumen de negocio, Segmentos/fases operativas, Flujo de dependencias entre módulos y un diagrama `mermaid` (`flowchart TD`).',
                        ].join('\n'),
                    },
                },
            ],
        })
    );
}
