import { mcpAuthRouter } from '@modelcontextprotocol/sdk/server/auth/router.js';
import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import {
    InvalidOberonEnvError,
    resolveOberonEnvironment,
    resolvePublicBaseUrl,
    type AppConfig,
} from '../config/env.js';
import type { AuthValidator } from '../http/authValidator.js';
import type { OberonServerFactory } from '../mcp/serverFactory.js';
import { OBERON_OAUTH_SCOPES, OberonOAuthProvider } from '../oauth/oberonOAuthProvider.js';
import type { BlobStorageService } from '../storage/blobStorage.js';
import { createMcpRouter, type McpRouterHandle } from './mcpRouter.js';

export interface AuthenticatedRequest extends Request {
    token?: string;
    repositoryId?: string;
    oberonEnv?: string;
    apiBaseUrl?: string;
    hasExplicitOberonEnv?: boolean;
    oauthScopes?: string[];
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
    oauthProvider: OberonOAuthProvider;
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
 * Extrae el token JWT/OAuth desde Authorization: Bearer <token> o fallback x-api-key.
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
 * Construye la aplicación Express con probes (/health, /ready), OAuth 2.1 con pantalla de
 * consentimiento Oberon 360 (/authorize, /token, /register, /oauth/decision, .well-known),
 * protección DNS rebinding, enrutamiento multi-ambiente (/mcp/qa, /mcp/prod, /mcp/dev),
 * autenticación dual (OAuth 2.1 / Bearer JWT directo / x-api-key) y router Streamable HTTP (/mcp).
 */
export function createApp(deps: CreateAppDeps): AppInstance {
    const { config, authValidator, blobStorage, serverFactory } = deps;
    const app = express();
    const startedAt = Date.now();
    const allowedOriginHosts = parseOriginHosts(config.CORS_ALLOWED_ORIGINS);
    const publicBaseUrl = resolvePublicBaseUrl(config);
    const issuerUrl = new URL(publicBaseUrl);
    const resourceServerUrl = new URL('/mcp', issuerUrl);
    const oauthProvider = new OberonOAuthProvider(config);

    // Un único salto de proxy (Envoy ACA) evita falsos positivos de express-rate-limit
    app.set('trust proxy', 1);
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
            oauthEnabled: true,
            authorizationEndpoint: new URL('/authorize', issuerUrl).href,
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

    // Rutas estándar MCP OAuth 2.1 + Protected Resource Metadata (RFC 9728 / RFC 8414 / RFC 7591)
    const disableRateLimitInTest = config.NODE_ENV === 'test' ? { rateLimit: false as const } : {};
    app.use(
        mcpAuthRouter({
            provider: oauthProvider,
            issuerUrl,
            baseUrl: issuerUrl,
            resourceServerUrl,
            scopesSupported: [...OBERON_OAUTH_SCOPES],
            resourceName: 'Oberon 360 MCP Server',
            serviceDocumentationUrl: issuerUrl,
            clientRegistrationOptions: {
                clientIdGeneration: false,
                ...disableRateLimitInTest,
            },
            authorizationOptions: disableRateLimitInTest,
            tokenOptions: disableRateLimitInTest,
            revocationOptions: disableRateLimitInTest,
        })
    );

    // Metadata RFC 9728 adicional para clientes que consulten /.well-known/oauth-protected-resource
    // en raíz o con sufijo de ambiente (/mcp/qa, /mcp/prod, /mcp/dev)
    const buildPrm = (resourcePath: string) => ({
        resource: new URL(resourcePath, issuerUrl).href,
        authorization_servers: [issuerUrl.href],
        scopes_supported: [...OBERON_OAUTH_SCOPES],
        resource_name: 'Oberon 360 MCP Server',
    });

    app.get('/.well-known/oauth-protected-resource', (_req: Request, res: Response) => {
        res.status(200).json(buildPrm('/mcp'));
    });

    for (const envName of ['qa', 'prod', 'dev'] as const) {
        app.get(
            `/.well-known/oauth-protected-resource/mcp/${envName}`,
            (_req: Request, res: Response) => {
                res.status(200).json(buildPrm(`/mcp/${envName}`));
            }
        );
    }

    // Endpoint receptor del formulario de login & consentimiento Oberon 360
    app.post(
        '/oauth/decision',
        express.urlencoded({ extended: false }),
        (req: Request, res: Response) => {
            void oauthProvider.handleDecision(req, res);
        }
    );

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
            pathSegment ||
            (typeof envHeader === 'string' && envHeader.trim() ? envHeader.trim() : undefined);

        try {
            const resolved = resolveOberonEnvironment(config, rawEnv);
            const authReq = req as AuthenticatedRequest;
            authReq.oberonEnv = resolved.env;
            authReq.apiBaseUrl = resolved.apiBaseUrl;
            authReq.hasExplicitOberonEnv = Boolean(rawEnv);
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

    const sendUnauthorized = (req: Request, res: Response, errorMsg: string) => {
        const prmPath = req.path.replace(/^\/+|\/+$/g, '');
        const resourceSuffix = prmPath ? `/mcp/${prmPath}` : '/mcp';
        const resourceMetadataUrl = new URL(
            `/.well-known/oauth-protected-resource${resourceSuffix}`,
            issuerUrl
        ).href;
        res.setHeader(
            'WWW-Authenticate',
            `Bearer resource_metadata="${resourceMetadataUrl}", scope="${OBERON_OAUTH_SCOPES.join(' ')}"`
        );
        res.status(401).json({ error: errorMsg });
    };

    // Autenticación OAuth 2.1 (obt_...), JWT directo Oberon o x-api-key + x-repository-id
    app.use('/mcp', async (req: Request, res: Response, next: NextFunction) => {
        if (req.method === 'OPTIONS') {
            next();
            return;
        }

        const rawToken = extractAuthToken(req);
        if (!rawToken) {
            sendUnauthorized(
                req,
                res,
                'Missing authentication token (OAuth 2.1 Bearer, JWT directo o x-api-key)'
            );
            return;
        }

        const authReq = req as AuthenticatedRequest;
        const repoHeader = req.headers['x-repository-id'];
        const explicitRepo =
            typeof repoHeader === 'string' && repoHeader.trim() ? repoHeader.trim() : undefined;

        if (rawToken.startsWith('obt_')) {
            const oauthPayload = oauthProvider.decodeOAuthAccessToken(rawToken);
            if (!oauthPayload) {
                sendUnauthorized(req, res, 'Token OAuth inválido o expirado.');
                return;
            }

            if (!authReq.hasExplicitOberonEnv && oauthPayload.oberonEnv !== 'default') {
                const envFromOAuth = resolveOberonEnvironment(config, oauthPayload.oberonEnv);
                authReq.oberonEnv = envFromOAuth.env;
                authReq.apiBaseUrl = envFromOAuth.apiBaseUrl;
                res.setHeader('X-Oberon-Env', envFromOAuth.env);
            }

            const isValid = await authValidator.validate(oauthPayload.oberonJwt, authReq.apiBaseUrl);
            if (!isValid) {
                sendUnauthorized(req, res, 'La sesión de Oberon 360 expiró; vuelve a autenticarte.');
                return;
            }

            authReq.token = oauthPayload.oberonJwt;
            authReq.repositoryId = explicitRepo ?? oauthPayload.repositoryId;
            authReq.oauthScopes = oauthPayload.scopes;
            next();
            return;
        }

        const isValid = await authValidator.validate(rawToken, authReq.apiBaseUrl);
        if (!isValid) {
            sendUnauthorized(req, res, 'Token inválido o expirado.');
            return;
        }

        authReq.token = rawToken;
        authReq.repositoryId = explicitRepo;
        next();
    });

    const mcpHandle = createMcpRouter({
        mode: config.MCP_TRANSPORT_MODE,
        serverFactory,
    });

    app.use('/mcp', mcpHandle.router);

    return { app, mcpHandle, oauthProvider };
}
