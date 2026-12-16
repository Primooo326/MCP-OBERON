import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { FunctionalitiesService } from '../../services/functionalities.service.js';

export function registerFunctionalitiesResources(
    server: McpServer,
    service: FunctionalitiesService
): void {
    const template = new ResourceTemplate('oberon://functionalities/{id}/schema', {
        list: undefined,
    });

    server.registerResource(
        'oberon_functionality_schema',
        template,
        {
            title: 'Esquema Dinámico de Funcionalidad',
            description:
                'Consulta en vivo la definición de campos (columnId, titulo, tipo, selectedModule) de una funcionalidad por su _id.',
            mimeType: 'application/json',
        },
        async (uri, variables) => {
            const id = Array.isArray(variables.id) ? variables.id[0] : variables.id;
            if (!id) {
                throw new Error('Se requiere el ID de la funcionalidad');
            }
            const func = await service.getFunctionalityById(id);
            if (!func) {
                throw new Error(`Funcionalidad '${id}' no encontrada`);
            }

            const summary = {
                _id: func._id,
                id: func.id,
                name: func.name,
                label: func.label,
                description: func.description,
                moduleType: func.moduleType,
                fields: (func.parametros ?? []).map((p: any) => ({
                    columnId: p.columnId,
                    titulo: p.titulo,
                    tipo: p.tipo,
                    obligatorio: Boolean(p.obligatorio),
                    selectedModule: p.selectedModule || p.referencia || undefined,
                })),
            };

            return {
                contents: [
                    {
                        uri: uri.href,
                        mimeType: 'application/json',
                        text: JSON.stringify(summary, null, 2),
                    },
                ],
            };
        }
    );
}
