import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

export type McpLogLevel =
    | 'debug'
    | 'info'
    | 'notice'
    | 'warning'
    | 'error'
    | 'critical'
    | 'alert'
    | 'emergency';

/**
 * Envía notificaciones de logging MCP al cliente si el transporte soporta notificaciones.
 * Nunca lanza excepciones si el cliente no escucha o la sesión ya cerró.
 */
export async function sendMcpLog(
    server: McpServer,
    level: McpLogLevel,
    loggerName: string,
    data: unknown
): Promise<void> {
    try {
        await server.sendLoggingMessage({
            level,
            logger: loggerName,
            data,
        });
    } catch {
        // Ignorar en modo stateless o si el cliente no tiene stream SSE abierto
    }
}
