import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult, ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import type { z } from 'zod';
import { OberonApiError } from '../http/errors.js';
import { getLogger } from '../observability/logger.js';
import { sendMcpLog } from '../observability/mcpLogger.js';

export interface OberonToolDefinition<
    InputShape extends Record<string, z.ZodTypeAny>,
    OutputShape extends Record<string, z.ZodTypeAny>
> {
    name: string;
    title: string;
    description: string;
    inputSchema: InputShape;
    outputSchema: OutputShape;
    annotations: ToolAnnotations;
}

const serverScopesMap = new WeakMap<McpServer, string[]>();

const ADMIN_SCOPE_TOOLS = new Set([
    'oberon_functionalities_create',
    'oberon_functionalities_update',
    'oberon_projects_create',
    'oberon_projects_create_segment',
    'oberon_clients_assign_module',
    'oberon_roles_assign_module',
    'oberon_roles_assign_permission',
]);

export function setServerScopes(server: McpServer, scopes?: string[]): void {
    if (scopes && scopes.length > 0) {
        serverScopesMap.set(server, scopes);
    }
}

export function getRequiredScope(
    toolName: string,
    annotations: ToolAnnotations
): 'oberon:read' | 'oberon:write' | 'oberon:admin' {
    if (ADMIN_SCOPE_TOOLS.has(toolName)) {
        return 'oberon:admin';
    }
    return annotations.readOnlyHint === true ? 'oberon:read' : 'oberon:write';
}

/**
 * Registra una herramienta MCP con server.registerTool, emitiendo structuredContent + content fallback,
 * Tool Annotations estándar, logging estructurado pino y notificaciones MCP seguras.
 */
export function registerOberonTool<
    InputShape extends Record<string, z.ZodTypeAny>,
    OutputShape extends Record<string, z.ZodTypeAny>,
    ResultT extends Record<string, unknown>
>(
    server: McpServer,
    def: OberonToolDefinition<InputShape, OutputShape>,
    handler: (args: z.infer<z.ZodObject<InputShape>>) => Promise<ResultT>
): void {
    server.registerTool(
        def.name,
        {
            title: def.title,
            description: def.description,
            inputSchema: def.inputSchema,
            outputSchema: def.outputSchema,
            annotations: def.annotations,
        },
        (async (args: unknown): Promise<CallToolResult> => {
            const logger = getLogger();
            const startedAt = Date.now();

            const grantedScopes = serverScopesMap.get(server);
            if (grantedScopes) {
                const requiredScope = getRequiredScope(def.name, def.annotations);
                if (!grantedScopes.includes(requiredScope)) {
                    logger.warn(
                        { tool: def.name, requiredScope, grantedScopes },
                        `Permiso insuficiente para ejecutar ${def.name}`
                    );
                    return {
                        isError: true,
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(
                                    {
                                        type: 'error',
                                        success: false,
                                        code: 'insufficient_scope',
                                        tool: def.name,
                                        requiredScope,
                                        grantedScopes,
                                        message: `Tu sesión OAuth no tiene el permiso "${requiredScope}" requerido para ejecutar "${def.name}". Re-autoriza el plugin seleccionando ese permiso.`,
                                    },
                                    null,
                                    2
                                ),
                            },
                        ],
                    };
                }
            }

            logger.info({ tool: def.name, status: 'started' }, `Iniciando tool ${def.name}`);
            void sendMcpLog(server, 'info', def.name, { status: 'started' });

            try {
                const structuredResult = await handler(args as z.infer<z.ZodObject<InputShape>>);
                const durationMs = Date.now() - startedAt;

                logger.info(
                    { tool: def.name, status: 'completed', durationMs },
                    `Tool ${def.name} completada`
                );
                void sendMcpLog(server, 'info', def.name, {
                    status: 'completed',
                    durationMs,
                });

                return {
                    structuredContent: structuredResult,
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(structuredResult, null, 2),
                        },
                    ],
                };
            } catch (err) {
                const durationMs = Date.now() - startedAt;
                const safeError =
                    err instanceof OberonApiError
                        ? err.toSafeObject()
                        : {
                              message:
                                  err instanceof Error
                                      ? err.message
                                      : 'Error inesperado ejecutando la herramienta.',
                          };

                logger.error(
                    { tool: def.name, status: 'failed', durationMs, error: safeError },
                    `Error en tool ${def.name}`
                );
                void sendMcpLog(server, 'error', def.name, {
                    status: 'failed',
                    durationMs,
                    error: safeError,
                });

                return {
                    isError: true,
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(
                                {
                                    type: 'error',
                                    success: false,
                                    tool: def.name,
                                    ...safeError,
                                },
                                null,
                                2
                            ),
                        },
                    ],
                };
            }
        }) as any
    );
}
