import { jest } from '@jest/globals';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import axios from 'axios';
import { loadEnv } from '../../src/config/env.js';
import { createOberonClient } from '../../src/http/oberonClient.js';
import { LUNA_SYSTEM_INSTRUCTIONS } from '../../src/mcp/instructions.js';
import { registerAllPrompts } from '../../src/mcp/prompts/index.js';
import { registerAllResources } from '../../src/mcp/resources/index.js';
import { createOberonServices, registerAllTools } from '../../src/mcp/tools/index.js';
import type { BlobStorageService } from '../../src/storage/blobStorage.js';
import { ExcelExporter } from '../../src/storage/excelExporter.js';

describe('MCP Server Integration (InMemoryTransport)', () => {
    let client: Client;
    let server: McpServer;
    let mockGet: jest.Mock;
    let mockPost: jest.Mock;

    beforeEach(async () => {
        const config = loadEnv({
            API_BASE_URL: 'https://api.test.oberon360.com/api',
            NODE_ENV: 'test',
        });

        mockGet = jest.fn(async (url: string) => {
            if (url === '/core/users') {
                return {
                    data: {
                        data: [{ id: 'u1', name: 'Juan Morales', username: 'jmorales' }],
                        meta: { itemCount: 1 },
                    },
                };
            }
            if (url === '/functionalities/admin/func_1') {
                return {
                    data: {
                        data: {
                            _id: 'func_1',
                            name: 'Inspecciones',
                            label: 'Inspecciones',
                            parametros: [
                                { columnId: 'col_fecha', titulo: 'FECHA ENTRADA', tipo: 'date-time' },
                                { columnId: 'col_estado', titulo: 'ESTADO', tipo: 'text' },
                            ],
                        },
                    },
                };
            }
            throw new Error(`Unexpected GET ${url}`);
        });

        mockPost = jest.fn(async (url: string, body: any) => {
            if (url === '/functionalities/register/findAllFilters/func_1') {
                return {
                    data: {
                        data: [{ _id: 'rec_1', col_fecha: '2026-12-10T10:00:00Z', col_estado: 'Activo' }],
                        meta: { itemCount: 1, pageCount: 1 },
                    },
                };
            }
            return { data: { data: [], meta: {} } };
        });

        jest.spyOn(axios, 'create').mockReturnValue({
            get: mockGet,
            post: mockPost,
            put: jest.fn(),
            delete: jest.fn(),
        } as any);

        const fakeBlob: BlobStorageService = {
            isConfigured: () => true,
            uploadExcelBuffer: async (_buf, filename) => ({
                filename,
                blobPath: `exports/${filename}`,
                url: `https://blob.test/mcp-exports/${filename}?sv=sas`,
                expiresAt: '2026-12-16T22:00:00.000Z',
            }),
        };

        server = new McpServer(
            { name: 'oberon-mcp-server', version: '2.0.0' },
            {
                instructions: LUNA_SYSTEM_INSTRUCTIONS,
                capabilities: {
                    tools: { listChanged: true },
                    resources: { listChanged: true },
                    prompts: { listChanged: true },
                    logging: {},
                },
            }
        );

        const oberonClient = createOberonClient({
            baseURL: config.API_BASE_URL,
            token: 'test-jwt',
            repositoryId: 'repo-123',
        });
        const services = createOberonServices(oberonClient, config, new ExcelExporter(fakeBlob));
        registerAllTools(server, services);
        registerAllResources(server, services);
        registerAllPrompts(server);

        client = new Client({ name: 'jest-mcp-client', version: '1.0.0' });
        const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
        await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    });

    afterEach(async () => {
        jest.restoreAllMocks();
        await client.close();
        await server.close();
    });

    it('lista tools en snake_case con annotations y outputSchema', async () => {
        const res = await client.listTools();
        expect(res.tools.length).toBe(31);

        const usersList = res.tools.find((t) => t.name === 'oberon_users_list');
        expect(usersList).toBeDefined();
        expect(usersList?.annotations?.readOnlyHint).toBe(true);
        expect(usersList?.outputSchema).toBeDefined();

        const usersCreate = res.tools.find((t) => t.name === 'oberon_users_create');
        expect(usersCreate?.annotations?.readOnlyHint).toBe(false);
        expect(usersCreate?.annotations?.destructiveHint).toBe(false);

        const whatsapp = res.tools.find((t) => t.name === 'oberon_whatsapp_send');
        expect(whatsapp?.annotations?.openWorldHint).toBe(true);
    });

    it('ejecuta oberon_users_list y oberon_records_search devolviendo structuredContent y SAS Excel', async () => {
        const usersRes = await client.callTool({
            name: 'oberon_users_list',
            arguments: { terminoBusqueda: 'Juan' },
        });
        expect(usersRes.isError).toBeFalsy();
        expect((usersRes.structuredContent as any).count).toBe(1);

        const recordsRes = await client.callTool({
            name: 'oberon_records_search',
            arguments: {
                idFuncionalidad: 'func_1',
                filtro: { 'FECHA ENTRADA': { between: ['2026-12-01', '2026-12-16'] } },
                exportToExcel: true,
            },
        });
        expect(recordsRes.isError).toBeFalsy();
        const structured = recordsRes.structuredContent as any;
        expect(structured.count).toBe(1);
        expect(structured.meta.excelUrl).toContain('?sv=sas');
        // Verifica que se envió el filtro traducido nativamente sin hack de take=1000
        expect(mockPost).toHaveBeenCalledWith(
            '/functionalities/register/findAllFilters/func_1',
            {
                filters: {
                    columns: [{ col_fecha: { between: ['2026-12-01', '2026-12-16'] } }],
                },
                discriminatedLocation: false,
            },
            expect.objectContaining({
                params: { take: 10, page: 1, order: 'DESC' },
            })
        );
    });

    it('devuelve isError: true limpio cuando falla Back_360', async () => {
        mockGet.mockRejectedValueOnce(new Error('Backend unavailable'));
        const res = await client.callTool({
            name: 'oberon_users_list',
            arguments: {},
        });
        expect(res.isError).toBe(true);
        const text = (res.content as any)[0].text;
        expect(text).toContain('Backend unavailable');
    });

    it('expone resources estáticos, templates dinámicos y prompts', async () => {
        const resources = await client.listResources();
        const uris = resources.resources.map((r) => r.uri);
        expect(uris).toContain('oberon://context/ecosystem');
        expect(uris).toContain('oberon://guides/advanced-filters');
        expect(uris).toContain('oberon://skills/crear-usuario');

        const guide = await client.readResource({ uri: 'oberon://guides/advanced-filters' });
        expect((guide.contents[0] as any).text).toContain('oberon_records_search');

        const schemaRes = await client.readResource({
            uri: 'oberon://functionalities/func_1/schema',
        });
        expect((schemaRes.contents[0] as any).text).toContain('col_fecha');

        const prompts = await client.listPrompts();
        expect(prompts.prompts.map((p) => p.name)).toEqual(
            expect.arrayContaining([
                'create_user_workflow',
                'query_functionality_records',
                'analyze_project_architecture',
            ])
        );

        const promptRes = await client.getPrompt({
            name: 'analyze_project_architecture',
            arguments: { proyecto: 'tracking' },
        });
        expect((promptRes.messages[0].content as any).text).toContain('oberon_project_context');
    });
});
