import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { OberonServices } from '../tools/index.js';
import { registerContextResources } from './context.resources.js';
import { registerFunctionalitiesResources } from './functionalities.resources.js';
import { registerSkillsResources } from './skills.resources.js';

export function registerAllResources(server: McpServer, services: OberonServices): void {
    registerContextResources(server);
    registerSkillsResources(server);
    registerFunctionalitiesResources(server, services.functionalities);
}
