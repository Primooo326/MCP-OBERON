import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SKILLS_DIR = path.resolve(__dirname, '../../assets/skills');

function sanitizeSkillId(raw: string): string {
    return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function registerSkillsResources(server: McpServer): void {
    const template = new ResourceTemplate('oberon://skills/{skillId}', {
        list: async () => {
            try {
                const entries = await fs.readdir(SKILLS_DIR, { withFileTypes: true });
                const resources = entries
                    .filter((e) => e.isFile() && e.name.endsWith('.md'))
                    .map((e) => {
                        const skillId = e.name.replace(/\.md$/i, '');
                        return {
                            uri: `oberon://skills/${skillId}`,
                            name: `skill_${skillId}`,
                            title: `Skill: ${skillId}`,
                            description: `Guía operativa paso a paso (${e.name})`,
                            mimeType: 'text/markdown',
                        };
                    });
                return { resources };
            } catch {
                return { resources: [] };
            }
        },
        complete: {
            skillId: async (prefix) => {
                try {
                    const entries = await fs.readdir(SKILLS_DIR, { withFileTypes: true });
                    return entries
                        .filter((e) => e.isFile() && e.name.endsWith('.md'))
                        .map((e) => e.name.replace(/\.md$/i, ''))
                        .filter((id) => id.startsWith(prefix));
                } catch {
                    return [];
                }
            },
        },
    });

    server.registerResource(
        'oberon_skill',
        template,
        {
            title: 'Guía de Flujo (Skill) de Oberon 360',
            description:
                'Guías operativas en Markdown para flujos multi-paso (ej. oberon://skills/crear-usuario).',
            mimeType: 'text/markdown',
        },
        async (uri, variables) => {
            const rawId = Array.isArray(variables.skillId)
                ? variables.skillId[0]
                : variables.skillId;
            const skillId = sanitizeSkillId(rawId || '');
            if (!skillId) {
                throw new Error('skillId inválido');
            }
            const filePath = path.join(SKILLS_DIR, `${skillId}.md`);
            const text = await fs.readFile(filePath, 'utf8');
            return {
                contents: [
                    {
                        uri: uri.href,
                        mimeType: 'text/markdown',
                        text,
                    },
                ],
            };
        }
    );
}
