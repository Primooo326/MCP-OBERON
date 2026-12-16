import { jest } from '@jest/globals';
import axios from 'axios';
import crypto from 'node:crypto';
import request from 'supertest';
import { loadEnv } from '../../src/config/env.js';
import type { AuthValidator } from '../../src/http/authValidator.js';
import { createServerFactory, type McpServerContext } from '../../src/mcp/serverFactory.js';
import { deriveSecretKey, sealPayload, unsealPayload } from '../../src/oauth/tokenCodec.js';
import type { BlobStorageService } from '../../src/storage/blobStorage.js';
import { createApp } from '../../src/transport/app.js';

function createPkcePair() {
    const verifier = crypto.randomBytes(32).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    return { verifier, challenge };
}

describe('OAuth 2.1 Stateless & Consent Flow', () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('sealPayload / unsealPayload valida integridad y rechaza alteraciones o prefijo incorrecto', () => {
        const key = deriveSecretKey('test-oauth-secret-key-2026');
        const token = sealPayload('obt', { sub: 'u1', scopes: ['oberon:read'] }, key);
        expect(token.startsWith('obt_')).toBe(true);
        expect(unsealPayload('obt', token, key)).toEqual({ sub: 'u1', scopes: ['oberon:read'] });
        expect(unsealPayload('oba', token, key)).toBeNull();

        const tampered = token.slice(0, -3) + 'xxx';
        expect(unsealPayload('obt', tampered, key)).toBeNull();
        expect(unsealPayload('obt', token, deriveSecretKey('other-key'))).toBeNull();
    });

    it('ejecuta flujo OAuth 2.1 completo (metadata -> register -> authorize -> decision -> token -> /mcp con enforcement de scopes)', async () => {
        const config = loadEnv({
            API_BASE_URL: 'https://api.oberon360.com/api',
            API_BASE_URL_PROD: 'https://api.oberon360.com/api',
            API_BASE_URL_QA: 'https://api-qa.oberon360.com/api',
            API_BASE_URL_DEV: 'https://api.dev.oberon360.com/api',
            DEFAULT_OBERON_ENV: 'qa',
            NODE_ENV: 'test',
            PUBLIC_BASE_URL: 'https://mcp.oberon360.com',
            OAUTH_SECRET: 'unit-test-oauth-secret-value',
            MCP_TRANSPORT_MODE: 'stateless',
        });

        const validateMock = jest.fn(async (token: string) => token === 'oberon-real-jwt');
        const authValidator = {
            validate: validateMock,
            invalidate: jest.fn(),
            clear: jest.fn(),
        } as unknown as AuthValidator;

        const blobStorage: BlobStorageService = {
            isConfigured: () => false,
            uploadExcelBuffer: jest.fn() as any,
        };

        const mockAxiosGet = jest.fn(async (url: string) => {
            if (url === '/core/projects/findAllProject') {
                return { data: { data: [{ id: 1, name: 'Demo' }], meta: {} } };
            }
            return { data: { data: [], meta: {} } };
        });

        jest.spyOn(axios, 'create').mockReturnValue({
            get: mockAxiosGet,
            post: jest.fn(),
            put: jest.fn(),
            delete: jest.fn(),
        } as any);

        const realFactory = createServerFactory({ config, blobStorage });
        const capturedContexts: McpServerContext[] = [];
        const { app } = createApp({
            config,
            authValidator,
            blobStorage,
            serverFactory: (ctx) => {
                capturedContexts.push(ctx);
                return realFactory(ctx);
            },
        });

        // 1. /mcp sin token responde 401 con WWW-Authenticate RFC 9728
        const unauthRes = await request(app).post('/mcp').send({});
        expect(unauthRes.status).toBe(401);
        expect(unauthRes.headers['www-authenticate']).toContain(
            'https://mcp.oberon360.com/.well-known/oauth-protected-resource/mcp'
        );

        // 2. Metadata OAuth & Protected Resource
        const prmRes = await request(app).get('/.well-known/oauth-protected-resource/mcp');
        expect(prmRes.status).toBe(200);
        expect(prmRes.body.authorization_servers).toEqual(['https://mcp.oberon360.com/']);

        const asRes = await request(app).get('/.well-known/oauth-authorization-server');
        expect(asRes.status).toBe(200);
        expect(asRes.body.authorization_endpoint).toBe('https://mcp.oberon360.com/authorize');
        expect(asRes.body.token_endpoint).toBe('https://mcp.oberon360.com/token');
        expect(asRes.body.registration_endpoint).toBe('https://mcp.oberon360.com/register');

        // 3. Dynamic Client Registration stateless (client_id obc_...)
        const regRes = await request(app).post('/register').send({
            client_name: 'Antigravity Test',
            redirect_uris: ['http://127.0.0.1:43210/callback'],
            token_endpoint_auth_method: 'none',
            grant_types: ['authorization_code'],
            response_types: ['code'],
        });
        expect(regRes.status).toBe(201);
        const clientId = regRes.body.client_id as string;
        expect(clientId.startsWith('obc_')).toBe(true);

        // 4. GET /authorize renderiza página HTML Oberon 360
        const pkce = createPkcePair();
        const authPageRes = await request(app).get('/authorize').query({
            client_id: clientId,
            redirect_uri: 'http://127.0.0.1:43210/callback',
            response_type: 'code',
            code_challenge: pkce.challenge,
            code_challenge_method: 'S256',
            state: 'xyz-state',
            scope: 'oberon:read oberon:write',
        });
        expect(authPageRes.status).toBe(200);
        expect(authPageRes.headers['content-type']).toContain('text/html');
        expect(authPageRes.headers['content-security-policy']).toContain("default-src 'none'");
        expect(authPageRes.headers['content-security-policy']).toContain("frame-ancestors 'none'");
        expect(authPageRes.headers['content-security-policy']).not.toContain('form-action');
        const match = authPageRes.text.match(/name="auth_req"\s+value="([^"]+)"/);
        expect(match).not.toBeNull();
        const authReqToken = match![1];

        // 5. Rechazar consentimiento retorna access_denied
        const denyRes = await request(app)
            .post('/oauth/decision')
            .type('form')
            .send({
                auth_req: authReqToken,
                action: 'deny',
            });
        expect(denyRes.status).toBe(302);
        expect(denyRes.headers.location).toContain('error=access_denied');
        expect(denyRes.headers.location).toContain('state=xyz-state');

        // 6. Aprobar consentimiento valida login en Back_360 QA y emite authorization code
        const axiosPostSpy = jest.spyOn(axios, 'post').mockResolvedValueOnce({
            status: 200,
            data: { statusCode: 200, data: { token: 'oberon-real-jwt' } },
        });

        const approveRes = await request(app)
            .post('/oauth/decision')
            .type('form')
            .send({
                auth_req: authReqToken,
                action: 'approve',
                env: 'qa',
                username: 'JAndrés',
                password: 'test-password',
                repositoryId: 'repo-99',
                scopes: 'oberon:read',
            });
        expect(approveRes.status).toBe(302);
        expect(axiosPostSpy).toHaveBeenCalledWith(
            'https://api-qa.oberon360.com/api/core/auth/login',
            { user: 'JAndrés', password: 'test-password' },
            expect.any(Object)
        );

        const callbackUrl = new URL(approveRes.headers.location);
        const code = callbackUrl.searchParams.get('code')!;
        expect(code.startsWith('oba_')).toBe(true);
        expect(callbackUrl.searchParams.get('state')).toBe('xyz-state');

        // 7. Intercambiar code + PKCE verifier por access_token obt_...
        const tokenRes = await request(app).post('/token').type('form').send({
            grant_type: 'authorization_code',
            client_id: clientId,
            code,
            code_verifier: pkce.verifier,
            redirect_uri: 'http://127.0.0.1:43210/callback',
        });
        expect(tokenRes.status).toBe(200);
        const accessToken = tokenRes.body.access_token as string;
        expect(accessToken.startsWith('obt_')).toBe(true);
        expect(tokenRes.body.scope).toBe('oberon:read');

        // Reuso de code rechazado
        const replayRes = await request(app).post('/token').type('form').send({
            grant_type: 'authorization_code',
            client_id: clientId,
            code,
            code_verifier: pkce.verifier,
            redirect_uri: 'http://127.0.0.1:43210/callback',
        });
        expect(replayRes.status).toBe(400);

        // 8. Llamar a /mcp con obt_... -> resuelve ambiente QA, repositoryId repo-99, permite lectura y bloquea escritura
        const readCall = await request(app)
            .post('/mcp')
            .set('Authorization', `Bearer ${accessToken}`)
            .set('Accept', 'application/json, text/event-stream')
            .send({
                jsonrpc: '2.0',
                id: 10,
                method: 'tools/call',
                params: {
                    name: 'oberon_projects_list',
                    arguments: {},
                },
            });
        expect(readCall.status).toBe(200);
        expect(readCall.headers['x-oberon-env']).toBe('qa');
        expect(capturedContexts.at(-1)?.repositoryId).toBe('repo-99');
        expect(capturedContexts.at(-1)?.oauthScopes).toEqual(['oberon:read']);

        const writeCall = await request(app)
            .post('/mcp')
            .set('Authorization', `Bearer ${accessToken}`)
            .set('Accept', 'application/json, text/event-stream')
            .send({
                jsonrpc: '2.0',
                id: 11,
                method: 'tools/call',
                params: {
                    name: 'oberon_users_create',
                    arguments: {
                        name: 'Prueba',
                        username: 'prueba',
                        email: 'prueba@example.com',
                        rolId: 1,
                        locations: ['loc1'],
                    },
                },
            });
        expect(writeCall.status).toBe(200);
        const bodyText = writeCall.text;
        expect(bodyText).toContain('insufficient_scope');
        expect(bodyText).toContain('oberon:write');
    });

    it('soporta flujo OOB (urn:ietf:wg:oauth:2.0:oob) mostrando el código oba_... en pantalla para copiar/pegar', async () => {
        const config = loadEnv({
            API_BASE_URL: 'https://api.oberon360.com/api',
            API_BASE_URL_PROD: 'https://api.oberon360.com/api',
            API_BASE_URL_QA: 'https://api-qa.oberon360.com/api',
            DEFAULT_OBERON_ENV: 'qa',
            NODE_ENV: 'test',
            PUBLIC_BASE_URL: 'https://mcp.oberon360.com',
            OAUTH_SECRET: 'unit-test-oauth-secret-value',
            MCP_TRANSPORT_MODE: 'stateless',
        });

        const authValidator = {
            validate: jest.fn(async () => true),
            invalidate: jest.fn(),
            clear: jest.fn(),
        } as unknown as AuthValidator;

        const blobStorage: BlobStorageService = {
            isConfigured: () => false,
            uploadExcelBuffer: jest.fn() as any,
        };

        const serverFactory = createServerFactory({ config, blobStorage });
        const { app } = createApp({
            config,
            authValidator,
            blobStorage,
            serverFactory,
        });

        const regRes = await request(app).post('/register').send({
            client_name: 'Antigravity OOB',
            redirect_uris: ['urn:ietf:wg:oauth:2.0:oob'],
            token_endpoint_auth_method: 'none',
            grant_types: ['authorization_code'],
            response_types: ['code'],
        });
        expect(regRes.status).toBe(201);
        const clientId = regRes.body.client_id as string;

        const pkce = createPkcePair();
        const authPageRes = await request(app).get('/authorize').query({
            client_id: clientId,
            redirect_uri: 'urn:ietf:wg:oauth:2.0:oob',
            response_type: 'code',
            code_challenge: pkce.challenge,
            code_challenge_method: 'S256',
            state: 'oob-state',
            scope: 'oberon:read',
        });
        expect(authPageRes.status).toBe(200);
        const authReqMatch = authPageRes.text.match(/name="auth_req"\s+value="([^"]+)"/);
        expect(authReqMatch).not.toBeNull();

        jest.spyOn(axios, 'post').mockResolvedValueOnce({
            status: 200,
            data: { statusCode: 200, data: { token: 'oberon-real-jwt' } },
        });

        const approveRes = await request(app)
            .post('/oauth/decision')
            .type('form')
            .send({
                auth_req: authReqMatch![1],
                action: 'approve',
                env: 'qa',
                username: 'JAndrés',
                password: 'test-password',
                scopes: 'oberon:read',
            });
        expect(approveRes.status).toBe(200);
        expect(approveRes.headers['content-type']).toContain('text/html');
        const codeMatch = approveRes.text.match(/>(oba_[A-Za-z0-9_-]+)</);
        expect(codeMatch).not.toBeNull();
        const oobCode = codeMatch![1];

        const tokenRes = await request(app).post('/token').type('form').send({
            grant_type: 'authorization_code',
            client_id: clientId,
            code: oobCode,
            code_verifier: pkce.verifier,
            redirect_uri: 'urn:ietf:wg:oauth:2.0:oob',
        });
        expect(tokenRes.status).toBe(200);
        expect((tokenRes.body.access_token as string).startsWith('obt_')).toBe(true);
    });
});
