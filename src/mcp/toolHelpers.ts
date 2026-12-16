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
