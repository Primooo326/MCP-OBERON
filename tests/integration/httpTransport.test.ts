import { jest } from '@jest/globals';
import request from 'supertest';
import { loadEnv } from '../../src/config/env.js';
import type { AuthValidator } from '../../src/http/authValidator.js';
import { createServerFactory, type McpServerContext } from '../../src/mcp/serverFactory.js';
import type { BlobStorageService } from '../../src/storage/blobStorage.js';
import { createApp } from '../../src/transport/app.js';

describe('HTTP Transport & Security Integration', () => {
    function buildTestApp(mode: 'stateless' | 'stateful' = 'stateless') {
        const config = loadEnv({
            API_BASE_URL: 'https://api.oberon360.com/api',
            API_BASE_URL_PROD: 'https://api.oberon360.com/api',
            API_BASE_URL_QA: 'https://api-qa.oberon360.com/api',
            API_BASE_URL_DEV: 'https://api.dev.oberon360.com/api',
            DEFAULT_OBERON_ENV: 'prod',
            NODE_ENV: 'production',
            MCP_TRANSPORT_MODE: mode,
            CORS_ALLOWED_ORIGINS: 'https://mcp.oberon360.com',
        });

        const validateMock = jest.fn(async (token: string, _baseUrl?: string) => token === 'valid-jwt');
        const authValidator = {
            validate: validateMock,
            invalidate: jest.fn(),
            clear: jest.fn(),
        } as unknown as AuthValidator;

        const blobStorage: BlobStorageService = {
            isConfigured: () => true,
            uploadExcelBuffer: jest.fn() as any,
        };

        const realFactory = createServerFactory({ config, blobStorage });
        const capturedContexts: McpServerContext[] = [];
        const serverFactory = (ctx: McpServerContext) => {
            capturedContexts.push(ctx);
            return realFactory(ctx);
        };

        const { app, mcpHandle } = createApp({
            config,
            authValidator,
            blobStorage,
            serverFactory,
        });

        return { app, mcpHandle, validateMock, capturedContexts };
    }

    it('responde 200 en /health y /ready exponiendo los ambientes disponibles', async () => {
        const { app } = buildTestApp('stateless');

        const health = await request(app).get('/health');
        expect(health.status).toBe(200);
        expect(health.body.status).toBe('ok');
        expect(health.body.transportMode).toBe('stateless');

        const ready = await request(app).get('/ready');
        expect(ready.status).toBe(200);
        expect(ready.body.status).toBe('ready');
        expect(ready.body.blobStorageConfigured).toBe(true);
        expect(ready.body.defaultEnvironment).toBe('prod');
        expect(ready.body.availableEnvironments).toEqual(['prod', 'qa', 'dev']);
        expect(ready.body.endpoints).toEqual({
            default: '/mcp',
            prod: '/mcp/prod',
            qa: '/mcp/qa',
            dev: '/mcp/dev',
        });
    });

    it('enruta a QA o Prod vía path (/mcp/qa, /mcp/prod) o header x-oberon-env y rechaza inválidos con 400', async () => {
        const { app, validateMock, capturedContexts } = buildTestApp('stateless');

        const initPayload = {
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: {
                protocolVersion: '2025-03-26',
                capabilities: {},
                clientInfo: { name: 'test', version: '1.0.0' },
            },
        };

        const qaPathRes = await request(app)
            .post('/mcp/qa')
            .set('Authorization', 'Bearer valid-jwt')
            .set('Accept', 'application/json, text/event-stream')
            .send(initPayload);
        expect(qaPathRes.status).toBe(200);
        expect(qaPathRes.headers['x-oberon-env']).toBe('qa');
        expect(validateMock).toHaveBeenLastCalledWith('valid-jwt', 'https://api-qa.oberon360.com/api');
        expect(capturedContexts.at(-1)?.apiBaseUrl).toBe('https://api-qa.oberon360.com/api');

        const qaHeaderRes = await request(app)
            .post('/mcp')
            .set('Authorization', 'Bearer valid-jwt')
            .set('x-oberon-env', 'qa')
            .set('Accept', 'application/json, text/event-stream')
            .send(initPayload);
        expect(qaHeaderRes.status).toBe(200);
        expect(qaHeaderRes.headers['x-oberon-env']).toBe('qa');
        expect(capturedContexts.at(-1)?.apiBaseUrl).toBe('https://api-qa.oberon360.com/api');

        const prodPathRes = await request(app)
            .post('/mcp/prod')
            .set('Authorization', 'Bearer valid-jwt')
            .set('Accept', 'application/json, text/event-stream')
            .send(initPayload);
        expect(prodPathRes.status).toBe(200);
        expect(prodPathRes.headers['x-oberon-env']).toBe('prod');
        expect(capturedContexts.at(-1)?.apiBaseUrl).toBe('https://api.oberon360.com/api');

        const invalidPathRes = await request(app)
            .post('/mcp/staging')
            .set('Authorization', 'Bearer valid-jwt')
            .send(initPayload);
        expect(invalidPathRes.status).toBe(400);
        expect(invalidPathRes.body.allowedEnvironments).toEqual(['prod', 'qa', 'dev']);

        const invalidHeaderRes = await request(app)
            .post('/mcp')
            .set('Authorization', 'Bearer valid-jwt')
            .set('x-oberon-env', 'https://evil.com')
            .send(initPayload);
        expect(invalidHeaderRes.status).toBe(400);
    });

    it('bloquea con 403 un Origin no permitido y acepta un Origin autorizado', async () => {
        const { app } = buildTestApp('stateless');

        const blocked = await request(app)
            .post('/mcp')
            .set('Origin', 'https://evil.attacker.com')
            .set('Authorization', 'Bearer valid-jwt')
            .send({});
        expect(blocked.status).toBe(403);

        const allowed = await request(app)
            .post('/mcp')
            .set('Origin', 'https://mcp.oberon360.com')
            .set('Authorization', 'Bearer valid-jwt')
            .set('Accept', 'application/json, text/event-stream')
            .send({
                jsonrpc: '2.0',
                id: 1,
                method: 'initialize',
                params: {
                    protocolVersion: '2025-03-26',
                    capabilities: {},
                    clientInfo: { name: 'test', version: '1.0.0' },
                },
            });
        expect(allowed.status).toBe(200);
    });

    it('exige token y soporta tanto Authorization Bearer como x-api-key', async () => {
        const { app } = buildTestApp('stateless');

        const missing = await request(app).post('/mcp').send({});
        expect(missing.status).toBe(401);

        const invalid = await request(app)
            .post('/mcp')
            .set('Authorization', 'Bearer wrong-jwt')
            .send({});
        expect(invalid.status).toBe(401);

        const initPayload = {
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: {
                protocolVersion: '2025-03-26',
                capabilities: {},
                clientInfo: { name: 'test', version: '1.0.0' },
            },
        };

        const withBearer = await request(app)
            .post('/mcp')
            .set('Authorization', 'Bearer valid-jwt')
            .set('x-repository-id', 'repo-abc')
            .set('Accept', 'application/json, text/event-stream')
            .send(initPayload);
        expect(withBearer.status).toBe(200);

        const withApiKey = await request(app)
            .post('/mcp')
            .set('x-api-key', 'valid-jwt')
            .set('Accept', 'application/json, text/event-stream')
            .send(initPayload);
        expect(withApiKey.status).toBe(200);
    });

    it('en modo stateless responde 405 en GET/DELETE y atiende tools/list sin sesión previa', async () => {
        const { app } = buildTestApp('stateless');

        const getRes = await request(app)
            .get('/mcp')
            .set('Authorization', 'Bearer valid-jwt');
        expect(getRes.status).toBe(405);

        const delRes = await request(app)
            .delete('/mcp')
            .set('Authorization', 'Bearer valid-jwt');
        expect(delRes.status).toBe(405);

        const toolsRes = await request(app)
            .post('/mcp')
            .set('Authorization', 'Bearer valid-jwt')
            .set('Accept', 'application/json, text/event-stream')
            .send({
                jsonrpc: '2.0',
                id: 2,
                method: 'tools/list',
                params: {},
            });
        expect(toolsRes.status).toBe(200);
        expect(toolsRes.text).toContain('oberon_users_list');
    });

    it('en modo stateful asigna mcp-session-id y permite cerrarlo limpiamente', async () => {
        const { app, mcpHandle } = buildTestApp('stateful');

        const initRes = await request(app)
            .post('/mcp')
            .set('Authorization', 'Bearer valid-jwt')
            .set('Accept', 'application/json, text/event-stream')
            .send({
                jsonrpc: '2.0',
                id: 1,
                method: 'initialize',
                params: {
                    protocolVersion: '2025-03-26',
                    capabilities: {},
                    clientInfo: { name: 'test', version: '1.0.0' },
                },
            });

        expect(initRes.status).toBe(200);
        const sessionId = initRes.headers['mcp-session-id'];
        expect(sessionId).toBeTruthy();
        expect(mcpHandle.getActiveSessionCount()).toBe(1);

        await mcpHandle.closeAllSessions();
        expect(mcpHandle.getActiveSessionCount()).toBe(0);
    });
});
