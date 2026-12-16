import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { Router } from 'express';
import type { AuthenticatedRequest } from './app.js';
import type { OberonServerFactory } from '../mcp/serverFactory.js';
import { getLogger } from '../observability/logger.js';

export interface McpRouterOptions {
    mode: 'stateless' | 'stateful';
    serverFactory: OberonServerFactory;
    sessionTimeoutMs?: number;
}

export interface McpRouterHandle {
    router: Router;
    closeAllSessions: () => Promise<void>;
    getActiveSessionCount: () => number;
}

export function createMcpRouter(options: McpRouterOptions): McpRouterHandle {
    const router = Router();
    const logger = getLogger();
    const sessionTimeoutMs = options.sessionTimeoutMs ?? 30 * 60 * 1000;

    if (options.mode === 'stateless') {
        router.post(['/', '/:env'], async (req: Request, res: Response) => {
            const authReq = req as AuthenticatedRequest;
            const server = options.serverFactory({
                token: authReq.token!,
                repositoryId: authReq.repositoryId,
                apiBaseUrl: authReq.apiBaseUrl,
                oberonEnv: authReq.oberonEnv,
                oauthScopes: authReq.oauthScopes,
            });
            const transport = new StreamableHTTPServerTransport({
                sessionIdGenerator: undefined,
            });

            let cleanedUp = false;
            const cleanup = () => {
                if (cleanedUp) return;
                cleanedUp = true;
                void transport.close().catch(() => {});
                void server.close().catch(() => {});
            };

            res.on('close', cleanup);

            try {
                await server.connect(transport);
                await transport.handleRequest(req, res, req.body);
            } catch (error) {
                logger.error({ err: error }, 'Error procesando POST /mcp en modo stateless');
                cleanup();
                if (!res.headersSent) {
                    res.status(500).json({
                        jsonrpc: '2.0',
                        error: { code: -32603, message: 'Internal server error' },
                        id: null,
                    });
                }
            }
        });

        const methodNotAllowed = (_req: Request, res: Response) => {
            res.status(405).json({
                jsonrpc: '2.0',
                error: {
                    code: -32000,
                    message: 'Método no permitido en modo stateless Streamable HTTP.',
                },
                id: null,
            });
        };

        router.get(['/', '/:env'], methodNotAllowed);
        router.delete(['/', '/:env'], methodNotAllowed);

        return {
            router,
            closeAllSessions: async () => {},
            getActiveSessionCount: () => 0,
        };
    }

    // Modo stateful opcional
    const transports: Record<string, StreamableHTTPServerTransport> = {};
    const servers: Record<string, McpServer> = {};
    const sessionLastActive: Record<string, number> = {};
    const activeStreams = new Set<string>();

    const cleanupInactiveSessions = async () => {
        const now = Date.now();
        for (const sessionId of Object.keys(sessionLastActive)) {
            if (activeStreams.has(sessionId)) continue;
            if (now - sessionLastActive[sessionId] > sessionTimeoutMs) {
                const transport = transports[sessionId];
                const srv = servers[sessionId];
                delete transports[sessionId];
                delete servers[sessionId];
                delete sessionLastActive[sessionId];
                try {
                    if (transport) {
                        transport.onclose = undefined;
                        await transport.close();
                    }
                    if (srv) await srv.close();
                } catch (err) {
                    logger.error({ err, sessionId }, 'Error cerrando sesión inactiva');
                }
            }
        }
    };

    const cleanupTimer = setInterval(() => {
        void cleanupInactiveSessions();
    }, 10 * 60 * 1000);
    cleanupTimer.unref();

    router.post(['/', '/:env'], async (req: Request, res: Response) => {
        const authReq = req as AuthenticatedRequest;
        const sessionId = req.headers['mcp-session-id'] as string | undefined;

        try {
            let transport: StreamableHTTPServerTransport;

            if (sessionId && transports[sessionId]) {
                transport = transports[sessionId];
                sessionLastActive[sessionId] = Date.now();
            } else if (!sessionId && isInitializeRequest(req.body)) {
                const server = options.serverFactory({
                    token: authReq.token!,
                    repositoryId: authReq.repositoryId,
                    apiBaseUrl: authReq.apiBaseUrl,
                    oberonEnv: authReq.oberonEnv,
                    oauthScopes: authReq.oauthScopes,
                });

                transport = new StreamableHTTPServerTransport({
                    sessionIdGenerator: () => randomUUID(),
                    onsessioninitialized: (newSessionId) => {
                        transports[newSessionId] = transport;
                        servers[newSessionId] = server;
                        sessionLastActive[newSessionId] = Date.now();
                    },
                });

                transport.onclose = () => {
                    if (transport.sessionId) {
                        const sid = transport.sessionId;
                        const srv = servers[sid];
                        delete servers[sid];
                        delete transports[sid];
                        delete sessionLastActive[sid];
                        activeStreams.delete(sid);
                        if (srv) void srv.close().catch(() => {});
                    }
                };

                await server.connect(transport);
            } else {
                res.status(400).json({
                    jsonrpc: '2.0',
                    error: {
                        code: -32000,
                        message:
                            'Petición incorrecta: falta mcp-session-id válido o la petición no es initialize.',
                    },
                    id: null,
                });
                return;
            }

            await transport.handleRequest(req, res, req.body);
        } catch (error) {
            logger.error({ err: error }, 'Error procesando POST /mcp en modo stateful');
            if (!res.headersSent) {
                res.status(500).json({
                    jsonrpc: '2.0',
                    error: { code: -32603, message: 'Internal server error' },
                    id: null,
                });
            }
        }
    });

    router.get(['/', '/:env'], async (req: Request, res: Response) => {
        const sessionId = req.headers['mcp-session-id'] as string | undefined;
        if (!sessionId || !transports[sessionId]) {
            res.status(400).send('ID de sesión inválido o faltante');
            return;
        }
        try {
            sessionLastActive[sessionId] = Date.now();
            activeStreams.add(sessionId);
            req.on('close', () => {
                activeStreams.delete(sessionId);
                sessionLastActive[sessionId] = Date.now();
            });
            await transports[sessionId].handleRequest(req, res);
        } catch (error) {
            logger.error({ err: error, sessionId }, 'Error en GET /mcp');
            if (!res.headersSent) {
                res.status(500).send('Error interno en stream SSE');
            }
        }
    });

    router.delete(['/', '/:env'], async (req: Request, res: Response) => {
        const sessionId = req.headers['mcp-session-id'] as string | undefined;
        if (!sessionId || !transports[sessionId]) {
            res.status(400).send('ID de sesión inválido o faltante');
            return;
        }
        try {
            activeStreams.delete(sessionId);
            delete sessionLastActive[sessionId];
            await transports[sessionId].handleRequest(req, res);
        } catch (error) {
            logger.error({ err: error, sessionId }, 'Error en DELETE /mcp');
            if (!res.headersSent) {
                res.status(500).send('Error procesando terminación de sesión');
            }
        }
    });

    return {
        router,
        getActiveSessionCount: () => Object.keys(transports).length,
        closeAllSessions: async () => {
            clearInterval(cleanupTimer);
            for (const sid of Object.keys(transports)) {
                const transport = transports[sid];
                const srv = servers[sid];
                delete transports[sid];
                delete servers[sid];
                delete sessionLastActive[sid];
                activeStreams.delete(sid);
                try {
                    if (transport) {
                        transport.onclose = undefined;
                        await transport.close();
                    }
                    if (srv) await srv.close();
                } catch (err) {
                    logger.error({ err, sessionId: sid }, 'Error cerrando sesión en shutdown');
                }
            }
        },
    };
}
