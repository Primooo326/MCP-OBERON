import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    FUNCTIONALITY_BUILDER_SPEC,
    VALID_PARAM_TYPES,
} from '../../services/functionalityBuilder.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ASSETS_DIR = path.resolve(__dirname, '../../assets');

const ECOSYSTEM_CONTEXT = `# Oberon 360 — Contexto del Ecosistema

**Empresa:** TSI (Thomas Seguridad Integral) — https://oberontsi.com/

Oberon 360 es la plataforma digital de inteligencia operativa y seguridad preventiva de TSI, integrada por tres pilares en operación:
1. **Gestores Operacionales en Campo:** Ejecutan protocolos y capturan información operativa en sitio.
2. **Analistas de Información:** Monitorean telemetría, novedades y tableros desde centros de control.
3. **Gestores de Riesgos Motorizados:** Validan y atienden eventos tácticamente en terreno.

## Arquitectura Viva (Módulos Dinámicos)
- **IFuncionalidad:** Esquema en MongoDB que define cada módulo dinámico (formulario, tabla, workflow o dashboard).
- **parametros (IParametro[]):** Define los campos, tipos, validaciones, relaciones (\`selectedModule\`, \`join\`) y alertas del módulo.
- **Multi-tenancy:** Back_360 soporta aislamiento por repositorio mediante la cabecera \`x-repository-id\`.
`;

const FUNCTIONALITIES_SCHEMA = {
    interfaces: {
        IFuncionalidad: {
            description:
                'Define la estructura completa de un módulo o pantalla dentro de Oberon 360.',
            properties: [
                { name: '_id', type: 'string', description: 'ObjectId único en MongoDB.' },
                { name: 'id', type: 'string', description: 'Identificador legible del módulo.' },
                { name: 'name', type: 'string', description: 'Nombre técnico del módulo.' },
                { name: 'label', type: 'string', description: 'Etiqueta visible en la UI.' },
                { name: 'location', type: 'string', description: 'Ruta URL del módulo en la UI.' },
                {
                    name: 'moduleType',
                    type: 'EModuleType',
                    description:
                        '1: Parametrizacion, 2: Gestion, 3: Autorizacion, 4: PowerBI, 5: Dashboard, 6: Integracion.',
                },
                {
                    name: 'structureLocation',
                    type: 'string',
                    description:
                        'Ruta estructural "<projectId>/<segmentId>/<functionalityId>". La colección física en MongoDB usa el "_id" de la funcionalidad.',
                },
                { name: 'description', type: 'string', description: 'Descripción funcional del módulo.' },
                {
                    name: 'parametros',
                    type: 'IParametro[]',
                    description: 'Definición de columnas y campos del formulario/tabla.',
                },
                {
                    name: 'discriminatedLocation',
                    type: 'boolean',
                    description: 'Si true, filtra registros por sedes autorizadas del usuario.',
                },
                {
                    name: 'selectedModuleP',
                    type: 'string',
                    description: 'ID opcional de módulo padre en relación jerárquica.',
                },
                {
                    name: 'selectedModuleC',
                    type: 'string',
                    description: 'ID opcional de módulo hijo.',
                },
            ],
        },
        IParametro: {
            description: 'Define un campo o columna dentro de una funcionalidad.',
            properties: [
                { name: 'columnId', type: 'string', description: 'ID inmutable del campo en MongoDB.' },
                { name: 'titulo', type: 'string', description: 'Título visible del campo.' },
                {
                    name: 'tipo',
                    type: 'string',
                    description: `Tipo de campo real en Front_360 (${VALID_PARAM_TYPES.join(', ')}).`,
                },
                { name: 'obligatorio', type: 'boolean', description: 'Indica si el campo es requerido.' },
                {
                    name: 'selectedModule',
                    type: 'string',
                    description: 'ID del módulo relacionado cuando el campo referencia otra funcionalidad.',
                },
                {
                    name: 'referencia',
                    type: 'string',
                    description: 'Referencia alternativa a otro módulo.',
                },
                {
                    name: 'opciones',
                    type: '{ value: string; label: string }[]',
                    description: 'Opciones estáticas para campos desplegables.',
                },
            ],
        },
    },
};

export function registerContextResources(server: McpServer): void {
    server.registerResource(
        'oberon_ecosystem_context',
        'oberon://context/ecosystem',
        {
            title: 'Contexto del Ecosistema Oberon 360',
            description:
                'Descripción ejecutiva y técnica de TSI y la arquitectura viva de Oberon 360.',
            mimeType: 'text/markdown',
        },
        async (uri) => ({
            contents: [
                {
                    uri: uri.href,
                    mimeType: 'text/markdown',
                    text: ECOSYSTEM_CONTEXT,
                },
            ],
        })
    );

    server.registerResource(
        'oberon_functionalities_schema',
        'oberon://context/schema-functionalities',
        {
            title: 'Esquema IFuncionalidad e IParametro',
            description:
                'Especificación estructural de módulos dinámicos (IFuncionalidad, EModuleType, IParametro).',
            mimeType: 'application/json',
        },
        async (uri) => ({
            contents: [
                {
                    uri: uri.href,
                    mimeType: 'application/json',
                    text: JSON.stringify(FUNCTIONALITIES_SCHEMA, null, 2),
                },
            ],
        })
    );

    server.registerResource(
        'oberon_functionality_builder_spec',
        'oberon://context/functionality-builder-spec',
        {
            title: 'Especificación del Constructor de Funcionalidades',
            description:
                'Catálogo completo de los 21 tipos reales de IParametro, reglas por tipo, FormLayout de 12 columnas, systemColumns y flujo de publicación en menú/roles.',
            mimeType: 'application/json',
        },
        async (uri) => ({
            contents: [
                {
                    uri: uri.href,
                    mimeType: 'application/json',
                    text: JSON.stringify(FUNCTIONALITY_BUILDER_SPEC, null, 2),
                },
            ],
        })
    );

    server.registerResource(
        'oberon_advanced_filters_guide',
        'oberon://guides/advanced-filters',
        {
            title: 'Guía de Filtros Avanzados de Oberon 360',
            description:
                'Referencia obligatoria para construir filtros JSON planos, operadores de fecha/relación y lógica $and/$or sobre funcionalidades.',
            mimeType: 'text/markdown',
        },
        async (uri) => {
            const filePath = path.join(ASSETS_DIR, 'guia_filtros_avanzados_oberon.md');
            const content = await fs.readFile(filePath, 'utf8');
            return {
                contents: [
                    {
                        uri: uri.href,
                        mimeType: 'text/markdown',
                        text: content,
                    },
                ],
            };
        }
    );
}
