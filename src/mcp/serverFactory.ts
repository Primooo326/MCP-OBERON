import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { AppConfig } from '../config/env.js';
import { createOberonClient } from '../http/oberonClient.js';
import type { BlobStorageService } from '../storage/blobStorage.js';
import { ExcelExporter } from '../storage/excelExporter.js';
import { LUNA_SYSTEM_INSTRUCTIONS } from './instructions.js';
import { registerAllPrompts } from './prompts/index.js';
import { registerAllResources } from './resources/index.js';
import { setServerScopes } from './toolHelpers.js';
import { createOberonServices, registerAllTools } from './tools/index.js';

export interface McpServerContext {
    token: string;
    repositoryId?: string;
    apiBaseUrl?: string;
    oberonEnv?: string;
    oauthScopes?: string[];
}

export interface ServerFactoryDeps {
    config: AppConfig;
    blobStorage: BlobStorageService;
}

export type OberonServerFactory = (ctx: McpServerContext) => McpServer;

/**
 * Crea una instancia configurada de McpServer por request (stateless) o por sesión (stateful)
 * enlazada al ambiente Oberon seleccionado (prod, qa, dev o default).
 */
export function createServerFactory(deps: ServerFactoryDeps): OberonServerFactory {
    const excelExporter = new ExcelExporter(deps.blobStorage);

    return (ctx: McpServerContext): McpServer => {
        const targetApiBaseUrl = (ctx.apiBaseUrl || deps.config.API_BASE_URL).replace(/\/+$/, '');

        const server = new McpServer(
            {
                name: 'oberon-mcp-server',
                version: '2.0.0',
            },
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

        const client = createOberonClient({
            baseURL: targetApiBaseUrl,
            token: ctx.token,
            repositoryId: ctx.repositoryId,
            timeoutMs: deps.config.HTTP_TIMEOUT_MS,
        });

        const services = createOberonServices(
            client,
            deps.config,
            excelExporter,
            targetApiBaseUrl
        );
        setServerScopes(server, ctx.oauthScopes);
        registerAllTools(server, services);
        registerAllResources(server, services);
        registerAllPrompts(server);

        return server;
    };
}
