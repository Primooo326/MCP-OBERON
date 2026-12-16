import type { OAuthRegisteredClientsStore } from '@modelcontextprotocol/sdk/server/auth/clients.js';
import { InvalidGrantError } from '@modelcontextprotocol/sdk/server/auth/errors.js';
import type {
    AuthorizationParams,
    OAuthServerProvider,
} from '@modelcontextprotocol/sdk/server/auth/provider.js';
import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';
import type {
    OAuthClientInformationFull,
    OAuthTokenRevocationRequest,
    OAuthTokens,
} from '@modelcontextprotocol/sdk/shared/auth.js';
import axios from 'axios';
import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import {
    InvalidOberonEnvError,
    resolveOberonEnvironment,
    type AppConfig,
    type OberonEnvName,
} from '../config/env.js';
import { getLogger } from '../observability/logger.js';
import { renderConsentPage, renderOobCodePage } from './consentPage.js';
import { deriveSecretKey, sealPayload, unsealPayload } from './tokenCodec.js';

export const OBERON_OAUTH_SCOPES = ['oberon:read', 'oberon:write', 'oberon:admin'] as const;
export type OberonOAuthScope = (typeof OBERON_OAUTH_SCOPES)[number];

const AUTH_REQUEST_TTL_SECONDS = 600;
const AUTH_CODE_TTL_SECONDS = 300;
const CLIENT_PREFIX = 'obc';
const AUTH_REQ_PREFIX = 'obreq';
const AUTH_CODE_PREFIX = 'oba';
const ACCESS_TOKEN_PREFIX = 'obt';

interface SealedAuthRequest {
    v: 1;
    clientId: string;
    clientName: string;
    redirectUri: string;
    codeChallenge: string;
    state?: string;
    resource?: string;
    requestedScopes: string[];
    defaultEnv: OberonEnvName | 'default';
    exp: number;
}

interface SealedAuthCode {
    v: 1;
    jti: string;
    clientId: string;
    redirectUri: string;
    codeChallenge: string;
    resource?: string;
    oberonEnv: OberonEnvName | 'default';
    oberonJwt: string;
    username: string;
    repositoryId?: string;
    scopes: OberonOAuthScope[];
    exp: number;
}

export interface SealedAccessToken {
    v: 1;
    clientId: string;
    oberonEnv: OberonEnvName | 'default';
    oberonJwt: string;
    username: string;
    repositoryId?: string;
    scopes: OberonOAuthScope[];
    exp: number;
}

function normalizeScopes(rawScopes: unknown): OberonOAuthScope[] {
    const validSet = new Set<string>(OBERON_OAUTH_SCOPES);
    const list = Array.isArray(rawScopes)
        ? rawScopes.map(String)
        : typeof rawScopes === 'string' && rawScopes.trim()
          ? rawScopes.split(/[\s,]+/)
          : [];
    const filtered = list.filter((s): s is OberonOAuthScope => validSet.has(s));
    return filtered.length > 0 ? Array.from(new Set(filtered)) : ['oberon:read'];
}

function isOobRedirectUri(redirectUri: string): boolean {
    return /^urn:ietf:wg:oauth:2\.0:oob(?::auto)?$/i.test(redirectUri.trim());
}

function formatSafeRedirectTarget(redirectUri: string): string {
    try {
        const parsed = new URL(redirectUri);
        return parsed.host
            ? `${parsed.protocol}//${parsed.host}`
            : `${parsed.protocol}${parsed.pathname}`;
    } catch {
        return 'invalid-uri';
    }
}

function setConsentSecurityHeaders(res: Response): void {
    // No incluir form-action 'self': en Chromium (CSP3) bloquea redirecciones 302 hacia el redirect_uri
    // del cliente OAuth (p. ej. http://127.0.0.1 o esquemas custom); redirect_uri ya se valida contra el cliente registrado.
    res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"
    );
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Frame-Options', 'DENY');
}

export class OberonOAuthProvider implements OAuthServerProvider {
    private readonly secretKey: Buffer;
    private readonly usedCodes = new Map<string, number>();

    public readonly clientsStore: OAuthRegisteredClientsStore;

    constructor(private readonly config: AppConfig) {
        const rawSecret =
            config.OAUTH_SECRET ||
            config.EXTERNAL_API_KEY ||
            `oberon-mcp-dev-secret-${config.API_BASE_URL}`;
        this.secretKey = deriveSecretKey(rawSecret);

        this.clientsStore = {
            getClient: (clientId: string): OAuthClientInformationFull | undefined => {
                const payload = unsealPayload<OAuthClientInformationFull>(
                    CLIENT_PREFIX,
                    clientId,
                    this.secretKey
                );
                if (!payload || !payload.redirect_uris) {
                    return undefined;
                }
                return {
                    ...payload,
                    client_id: clientId,
                };
            },
            registerClient: (
                client: Omit<OAuthClientInformationFull, 'client_id' | 'client_id_issued_at'>
            ): OAuthClientInformationFull => {
                const issuedAt = Math.floor(Date.now() / 1000);
                const payloadToSeal: Omit<OAuthClientInformationFull, 'client_id'> = {
                    ...client,
                    client_id_issued_at: issuedAt,
                };
                const clientId = sealPayload(CLIENT_PREFIX, payloadToSeal, this.secretKey);
                return {
                    ...payloadToSeal,
                    client_id: clientId,
                };
            },
        };
    }

    private pruneUsedCodes(now: number): void {
        for (const [jti, exp] of this.usedCodes.entries()) {
            if (exp <= now) {
                this.usedCodes.delete(jti);
            }
        }
    }

    async authorize(
        client: OAuthClientInformationFull,
        params: AuthorizationParams,
        res: Response
    ): Promise<void> {
        const now = Math.floor(Date.now() / 1000);
        const requestedScopes =
            params.scopes && params.scopes.length > 0
                ? normalizeScopes(params.scopes)
                : [...OBERON_OAUTH_SCOPES];

        let defaultEnv: OberonEnvName | 'default' = this.config.DEFAULT_OBERON_ENV ?? 'qa';
        if (params.resource?.pathname) {
            const seg = params.resource.pathname.replace(/^\/mcp\/?/i, '').split('/')[0]?.trim();
            if (seg === 'prod' || seg === 'qa' || seg === 'dev') {
                defaultEnv = seg;
            }
        }

        const sealedReq: SealedAuthRequest = {
            v: 1,
            clientId: client.client_id,
            clientName: client.client_name || 'Cliente MCP',
            redirectUri: params.redirectUri,
            codeChallenge: params.codeChallenge,
            state: params.state,
            resource: params.resource?.href,
            requestedScopes,
            defaultEnv,
            exp: now + AUTH_REQUEST_TTL_SECONDS,
        };

        const authReqToken = sealPayload(AUTH_REQ_PREFIX, sealedReq, this.secretKey);
        getLogger().info(
            {
                clientName: sealedReq.clientName,
                defaultEnv,
                redirectTarget: formatSafeRedirectTarget(sealedReq.redirectUri),
            },
            'Mostrando pantalla de autorización OAuth 2.1 Oberon 360'
        );
        setConsentSecurityHeaders(res);
        res.status(200).type('text/html; charset=utf-8').send(
            renderConsentPage({
                authReqToken,
                clientName: sealedReq.clientName,
                defaultEnv,
                selectedScopes: requestedScopes,
            })
        );
    }

    async handleDecision(req: Request, res: Response): Promise<void> {
        const logger = getLogger();
        const body = (req.body ?? {}) as Record<string, unknown>;
        const authReqToken = String(body.auth_req ?? '').trim();
        const now = Math.floor(Date.now() / 1000);

        const sealedReq = unsealPayload<SealedAuthRequest>(
            AUTH_REQ_PREFIX,
            authReqToken,
            this.secretKey
        );

        if (!sealedReq || sealedReq.exp <= now) {
            setConsentSecurityHeaders(res);
            res.status(400)
                .type('text/html; charset=utf-8')
                .send(
                    '<p style="font-family:sans-serif;padding:24px;">La solicitud de autorización expiró o no es válida. Vuelve a iniciar sesión desde tu cliente MCP.</p>'
                );
            return;
        }

        const action = String(body.action ?? 'approve').trim();
        if (action === 'deny') {
            if (isOobRedirectUri(sealedReq.redirectUri)) {
                setConsentSecurityHeaders(res);
                res.status(200)
                    .type('text/html; charset=utf-8')
                    .send(
                        '<p style="font-family:sans-serif;padding:24px;">Autorización cancelada en Oberon 360. Puedes cerrar esta ventana.</p>'
                    );
                return;
            }
            const denyUrl = new URL(sealedReq.redirectUri);
            denyUrl.searchParams.set('error', 'access_denied');
            denyUrl.searchParams.set(
                'error_description',
                'El usuario canceló la autorización en Oberon 360.'
            );
            if (sealedReq.state) {
                denyUrl.searchParams.set('state', sealedReq.state);
            }
            res.redirect(302, denyUrl.href);
            return;
        }

        const username = String(body.username ?? '').trim();
        const password = String(body.password ?? '');
        const repositoryId = String(body.repositoryId ?? '').trim() || undefined;
        const selectedScopes = normalizeScopes(body.scopes);
        const requestedEnvRaw = String(body.env ?? 'qa').trim();

        let resolvedEnv: { env: OberonEnvName | 'default'; apiBaseUrl: string };
        try {
            resolvedEnv = resolveOberonEnvironment(this.config, requestedEnvRaw);
        } catch (err) {
            const message =
                err instanceof InvalidOberonEnvError
                    ? err.message
                    : 'Ambiente seleccionado inválido.';
            setConsentSecurityHeaders(res);
            res.status(400)
                .type('text/html; charset=utf-8')
                .send(
                    renderConsentPage({
                        authReqToken,
                        clientName: sealedReq.clientName,
                        defaultEnv: sealedReq.defaultEnv,
                        selectedScopes,
                        defaultUsername: username,
                        defaultRepositoryId: repositoryId,
                        errorMessage: message,
                    })
                );
            return;
        }

        if (!username || !password) {
            setConsentSecurityHeaders(res);
            res.status(400)
                .type('text/html; charset=utf-8')
                .send(
                    renderConsentPage({
                        authReqToken,
                        clientName: sealedReq.clientName,
                        defaultEnv: resolvedEnv.env,
                        selectedScopes,
                        defaultUsername: username,
                        defaultRepositoryId: repositoryId,
                        errorMessage: 'Ingresa tu usuario y contraseña de Oberon 360.',
                    })
                );
            return;
        }

        try {
            const loginResp = await axios.post(
                `${resolvedEnv.apiBaseUrl}/core/auth/login`,
                { user: username, password },
                {
                    timeout: this.config.HTTP_TIMEOUT_MS,
                    headers: { 'Content-Type': 'application/json; charset=utf-8' },
                    validateStatus: () => true,
                }
            );

            const oberonJwt =
                loginResp.data?.data?.token ||
                loginResp.data?.data?.accessToken ||
                loginResp.data?.token;

            const statusCode = loginResp.data?.statusCode ?? loginResp.status;
            if (loginResp.status >= 400 || Number(statusCode) >= 400 || !oberonJwt) {
                const backendMsg =
                    typeof loginResp.data?.message === 'string' && loginResp.data.message.trim()
                        ? loginResp.data.message
                        : 'Usuario o contraseña incorrectos en el ambiente seleccionado.';
                setConsentSecurityHeaders(res);
                res.status(401)
                    .type('text/html; charset=utf-8')
                    .send(
                        renderConsentPage({
                            authReqToken,
                            clientName: sealedReq.clientName,
                            defaultEnv: resolvedEnv.env,
                            selectedScopes,
                            defaultUsername: username,
                            defaultRepositoryId: repositoryId,
                            errorMessage: backendMsg,
                        })
                    );
                return;
            }

            const codePayload: SealedAuthCode = {
                v: 1,
                jti: crypto.randomUUID(),
                clientId: sealedReq.clientId,
                redirectUri: sealedReq.redirectUri,
                codeChallenge: sealedReq.codeChallenge,
                resource: sealedReq.resource,
                oberonEnv: resolvedEnv.env,
                oberonJwt: String(oberonJwt),
                username,
                ...(repositoryId ? { repositoryId } : {}),
                scopes: selectedScopes,
                exp: now + AUTH_CODE_TTL_SECONDS,
            };

            const authorizationCode = sealPayload(AUTH_CODE_PREFIX, codePayload, this.secretKey);
            const redirectTarget = formatSafeRedirectTarget(sealedReq.redirectUri);

            if (isOobRedirectUri(sealedReq.redirectUri)) {
                logger.info(
                    {
                        oberonEnv: resolvedEnv.env,
                        scopes: selectedScopes,
                        redirectTarget,
                        oob: true,
                    },
                    'Autorización OAuth 2.1 aprobada por usuario en Oberon 360'
                );
                setConsentSecurityHeaders(res);
                res.status(200)
                    .type('text/html; charset=utf-8')
                    .send(
                        renderOobCodePage({
                            clientName: sealedReq.clientName,
                            code: authorizationCode,
                            oberonEnv: resolvedEnv.env,
                            scopes: selectedScopes,
                        })
                    );
                return;
            }

            const callbackUrl = new URL(sealedReq.redirectUri);
            callbackUrl.searchParams.set('code', authorizationCode);
            if (sealedReq.state) {
                callbackUrl.searchParams.set('state', sealedReq.state);
            }

            logger.info(
                {
                    oberonEnv: resolvedEnv.env,
                    scopes: selectedScopes,
                    redirectTarget,
                },
                'Autorización OAuth 2.1 aprobada por usuario en Oberon 360'
            );

            res.redirect(302, callbackUrl.href);
        } catch (err) {
            logger.error({ err }, 'Error comunicándose con Back_360 durante OAuth login');
            setConsentSecurityHeaders(res);
            res.status(502)
                .type('text/html; charset=utf-8')
                .send(
                    renderConsentPage({
                        authReqToken,
                        clientName: sealedReq.clientName,
                        defaultEnv: resolvedEnv.env,
                        selectedScopes,
                        defaultUsername: username,
                        defaultRepositoryId: repositoryId,
                        errorMessage:
                            'No se pudo validar tus credenciales contra Oberon 360 en este momento. Intenta de nuevo.',
                    })
                );
        }
    }

    async challengeForAuthorizationCode(
        client: OAuthClientInformationFull,
        authorizationCode: string
    ): Promise<string> {
        const now = Math.floor(Date.now() / 1000);
        const payload = unsealPayload<SealedAuthCode>(
            AUTH_CODE_PREFIX,
            authorizationCode,
            this.secretKey
        );
        if (!payload || payload.clientId !== client.client_id || payload.exp <= now) {
            throw new InvalidGrantError('Código de autorización inválido o expirado.');
        }
        return payload.codeChallenge;
    }

    async exchangeAuthorizationCode(
        client: OAuthClientInformationFull,
        authorizationCode: string,
        _codeVerifier?: string,
        redirectUri?: string,
        _resource?: URL
    ): Promise<OAuthTokens> {
        const now = Math.floor(Date.now() / 1000);
        this.pruneUsedCodes(now);

        const payload = unsealPayload<SealedAuthCode>(
            AUTH_CODE_PREFIX,
            authorizationCode,
            this.secretKey
        );
        if (!payload || payload.clientId !== client.client_id || payload.exp <= now) {
            throw new InvalidGrantError('Código de autorización inválido o expirado.');
        }
        if (this.usedCodes.has(payload.jti)) {
            throw new InvalidGrantError('El código de autorización ya fue utilizado.');
        }
        if (redirectUri && payload.redirectUri !== redirectUri) {
            throw new InvalidGrantError('redirect_uri no coincide con la solicitud original.');
        }

        this.usedCodes.set(payload.jti, payload.exp);

        const ttlSeconds = this.config.OAUTH_ACCESS_TOKEN_TTL_SECONDS;
        const exp = now + ttlSeconds;
        const accessTokenPayload: SealedAccessToken = {
            v: 1,
            clientId: client.client_id,
            oberonEnv: payload.oberonEnv,
            oberonJwt: payload.oberonJwt,
            username: payload.username,
            ...(payload.repositoryId ? { repositoryId: payload.repositoryId } : {}),
            scopes: payload.scopes,
            exp,
        };

        const accessToken = sealPayload(ACCESS_TOKEN_PREFIX, accessTokenPayload, this.secretKey);
        return {
            access_token: accessToken,
            token_type: 'bearer',
            expires_in: ttlSeconds,
            scope: payload.scopes.join(' '),
        };
    }

    async exchangeRefreshToken(
        _client: OAuthClientInformationFull,
        _refreshToken: string
    ): Promise<OAuthTokens> {
        throw new InvalidGrantError('Refresh tokens no habilitados; re-autentica en Oberon 360.');
    }

    decodeOAuthAccessToken(token: string): SealedAccessToken | null {
        const now = Math.floor(Date.now() / 1000);
        const payload = unsealPayload<SealedAccessToken>(
            ACCESS_TOKEN_PREFIX,
            token,
            this.secretKey
        );
        if (!payload || payload.exp <= now || !payload.oberonJwt) {
            return null;
        }
        return payload;
    }

    async verifyAccessToken(token: string): Promise<AuthInfo> {
        const payload = this.decodeOAuthAccessToken(token);
        if (!payload) {
            throw new InvalidGrantError('Access token OAuth inválido o expirado.');
        }
        return {
            token,
            clientId: payload.clientId,
            scopes: payload.scopes,
            expiresAt: payload.exp,
            extra: {
                oberonEnv: payload.oberonEnv,
                username: payload.username,
                repositoryId: payload.repositoryId,
            },
        };
    }

    async revokeToken(
        _client: OAuthClientInformationFull,
        _request: OAuthTokenRevocationRequest
    ): Promise<void> {
        // Tokens stateless expirables (exp) sin almacenamiento persistente.
    }
}
