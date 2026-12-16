import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import {
    InvalidOberonEnvError,
    resolveOberonEnvironment,
    type AppConfig,
} from '../config/env.js';
import type { AuthValidator } from '../http/authValidator.js';
import type { OberonServerFactory } from '../mcp/serverFactory.js';
import type { BlobStorageService } from '../storage/blobStorage.js';
import { createMcpRouter, type McpRouterHandle } from './mcpRouter.js';

export interface AuthenticatedRequest extends Request {
    token?: string;
    repositoryId?: string;
    oberonEnv?: string;
    apiBaseUrl?: string;
}

export interface CreateAppDeps {
    config: AppConfig;
    authValidator: AuthValidator;
    blobStorage: BlobStorageService;
    serverFactory: OberonServerFactory;
}

export interface AppInstance {
    app: Express;
    mcpHandle: McpRouterHandle;
}

function parseOriginHosts(origins: string[]): Set<string> {
    const hosts = new Set<string>();
    for (const raw of origins) {
        try {
            const parsed = new URL(raw);
            if (['http:', 'https:'].includes(parsed.protocol) && parsed.host) {
                hosts.add(parsed.host.toLowerCase());
            }
        } catch {
            if (!raw.includes('://') && raw.trim()) {
                hosts.add(raw.trim().toLowerCase());
            }
        }
    }
    return hosts;
}

function isLocalHostname(hostname: string): boolean {
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

/**
 * Extrae el token JWT desde Authorization: Bearer <token> o fallback x-api-key.
 */
export function extractAuthToken(req: Request): string | null {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.trim()) {
        const match = authHeader.match(/^Bearer\s+(.+)$/i);
        if (match?.[1]?.trim()) {
            return match[1].trim();
        }
    }

    const apiKeyHeader = req.headers['x-api-key'];
    if (typeof apiKeyHeader === 'string' && apiKeyHeader.trim()) {
        return apiKeyHeader.trim();
    }

    return null;
}

/**
 * Construye la aplicación Express con probes (/health, /ready), protección DNS rebinding,
 * enrutamiento multi-ambiente (/mcp/qa, /mcp/prod, /mcp/dev o header x-oberon-env),
 * autenticación dual (Bearer / x-api-key) y router Streamable HTTP (/mcp).
 */
export function createApp(deps: CreateAppDeps): AppInstance {
    const { config, authValidator, blobStorage, serverFactory } = deps;
    const app = express();
    const startedAt = Date.now();
    const allowedOriginHosts = parseOriginHosts(config.CORS_ALLOWED_ORIGINS);

    app.set('trust proxy', true);
    app.use(express.json({ limit: '2mb' }));

    app.get('/health', (_req: Request, res: Response) => {
        res.status(200).json({
            status: 'ok',
            service: 'oberon-mcp-server',
            version: '2.0.0',
            transportMode: config.MCP_TRANSPORT_MODE,
            uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
        });
    });

    app.get('/ready', (_req: Request, res: Response) => {
        res.status(200).json({
            status: 'ready',
            apiBaseUrlConfigured: Boolean(config.API_BASE_URL),
            blobStorageConfigured: blobStorage.isConfigured(),
            defaultEnvironment: config.DEFAULT_OBERON_ENV ?? 'default',
            availableEnvironments: ['prod', 'qa', 'dev'],
            endpoints: {
                default: '/mcp',
                prod: '/mcp/prod',
                qa: '/mcp/qa',
                dev: '/mcp/dev',
            },
        });
    });

    const isOriginAllowed = (originHeader: string | undefined, req: Request): boolean => {
        if (!originHeader) {
            return true;
        }
        try {
            const parsed = new URL(originHeader);
            if (!['http:', 'https:'].includes(parsed.protocol)) {
                return false;
            }
            const originHost = parsed.host.toLowerCase();
            if (allowedOriginHosts.has(originHost)) {
                return true;
            }
            const reqHost = req.get('host')?.trim().toLowerCase();
            const forwardedHost = req.get('x-forwarded-host')?.split(',')[0]?.trim().toLowerCase();
            if (originHost === reqHost || originHost === forwardedHost) {
                return true;
            }
            if (config.NODE_ENV !== 'production' && isLocalHostname(parsed.hostname.toLowerCase())) {
                return true;
            }
            return false;
        } catch {
            return false;
        }
    };

    // Guard de Origin contra DNS Rebinding
    app.use('/mcp', (req: Request, res: Response, next: NextFunction) => {
        const originHeader = req.headers.origin;
        if (!isOriginAllowed(originHeader, req)) {
            res.status(403).json({ error: 'Origin not allowed' });
            return;
        }
        next();
    });

    app.use(
        '/mcp',
        cors({
            origin: (origin, callback) => {
                callback(null, origin ? true : false);
            },
            allowedHeaders: [
                'Content-Type',
                'Accept',
                'Authorization',
                'x-api-key',
                'x-repository-id',
                'x-oberon-env',
                'mcp-session-id',
                'mcp-protocol-version',
                'last-event-id',
            ],
            exposedHeaders: ['Mcp-Session-Id', 'X-Oberon-Env'],
        })
    );

    // Resolución multi-ambiente (path /mcp/:env o cabecera x-oberon-env)
    app.use('/mcp', (req: Request, res: Response, next: NextFunction) => {
        if (req.method === 'OPTIONS') {
            next();
            return;
        }

        const pathSegment = req.path.replace(/^\/+|\/+$/g, '');
        if (pathSegment.includes('/')) {
            res.status(404).json({ error: 'Ruta MCP no encontrada.' });
            return;
        }

        const envHeader = req.headers['x-oberon-env'];
        const rawEnv =
            pathSegment || (typeof envHeader === 'string' && envHeader.trim() ? envHeader.trim() : undefined);

        try {
            const resolved = resolveOberonEnvironment(config, rawEnv);
            const authReq = req as AuthenticatedRequest;
            authReq.oberonEnv = resolved.env;
            authReq.apiBaseUrl = resolved.apiBaseUrl;
            res.setHeader('X-Oberon-Env', resolved.env);
            next();
        } catch (err) {
            if (err instanceof InvalidOberonEnvError) {
                res.status(400).json({
                    error: err.message,
                    allowedEnvironments: ['prod', 'qa', 'dev'],
                });
                return;
            }
            next(err);
        }
    });

    // Autenticación dual + extracción de x-repository-id
    app.use('/mcp', async (req: Request, res: Response, next: NextFunction) => {
        if (req.method === 'OPTIONS') {
            next();
            return;
        }

        const token = extractAuthToken(req);
        if (!token) {
            res.status(401).json({
                error: 'Missing authentication token (Authorization: Bearer <token> or x-api-key)',
            });
            return;
        }

        const authReq = req as AuthenticatedRequest;
        const isValid = await authValidator.validate(token, authReq.apiBaseUrl);
        if (!isValid) {
            res.status(401).json({ error: 'Token inválido o expirado.' });
            return;
        }

        const repoHeader = req.headers['x-repository-id'];
        authReq.token = token;
        authReq.repositoryId =
            typeof repoHeader === 'string' && repoHeader.trim() ? repoHeader.trim() : undefined;

        next();
    });

    const mcpHandle = createMcpRouter({
        mode: config.MCP_TRANSPORT_MODE,
        serverFactory,
    });

    app.use('/mcp', mcpHandle.router);

    return { app, mcpHandle };
}
