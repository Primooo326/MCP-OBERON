import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerWorkflowPrompts } from './workflows.prompts.js';

export function registerAllPrompts(server: McpServer): void {
    registerWorkflowPrompts(server);
}
