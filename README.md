# Servidor MCP — Oberon 360 (`v2.0.0`)

Servidor **Model Context Protocol (MCP)** basado en `@modelcontextprotocol/sdk` (`^1.32.2`) y transporte **Streamable HTTP** (`stateless` por defecto, listo para escalar en Azure Container Apps). Conecta agentes de IA (Luna, n8n, IDEs, MCP Inspector) con el backend **Back_360** de Oberon 360.

---

## Características Principales

- **Estándar MCP moderno:** `registerTool` con `inputSchema`, `outputSchema`, `structuredContent` y **Tool Annotations** (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`), además de `registerResource` (`ResourceTemplate`) y `registerPrompt`.
- **Streamable HTTP Stateless (con modo Stateful opcional):** cada request a `POST /mcp` es independiente (`MCP_TRANSPORT_MODE=stateless`), permitiendo escalado horizontal y cold starts sin pérdida de sesión.
- **Autenticación dual y Multi-tenancy:** acepta `Authorization: Bearer <JWT>` o `x-api-key: <JWT>`, con caché TTL configurable (`60s`), protección de `Origin` contra DNS rebinding y propagación de `x-repository-id`.
- **Exportación Excel a Azure Blob Storage:** genera libros `.xlsx` en memoria (sanitización de hojas ≤31 chars y celdas ≤32,767 chars) y devuelve una **URL SAS temporal** de solo lectura (`excelUrl`, `excelExpiresAt`).
- **Observabilidad y Probes:** logs JSON estructurados con `pino` (con redacción de secretos) y endpoints `GET /health` y `GET /ready`.

---

## Conexión y Selección de Ambiente (`prod` / `qa` / `dev`)

- **Endpoint por defecto:** `POST /mcp` (local: `http://localhost:3001/mcp`, producción: `https://mcp.oberon360.com/mcp`)
- **Elegir ambiente por ruta URL (recomendado para clientes MCP como IDEs o Inspector):**
  - Producción (`https://api.oberon360.com/api`): `POST /mcp/prod`
  - QA (`https://api-qa.oberon360.com/api`): `POST /mcp/qa`
  - Desarrollo (`https://api.dev.oberon360.com/api`): `POST /mcp/dev`
- **O elegir ambiente por cabecera HTTP (sobre `/mcp`):**
  - `x-oberon-env: prod | qa | dev`
  - *(La respuesta incluye `X-Oberon-Env` confirmando el ambiente aplicado. Si se pasa un valor fuera de la allowlist, responde `400 Bad Request`.)*
- **Healthcheck:** `GET /health` y `GET /ready` (lista ambientes y endpoints disponibles)
- **Cabeceras de autenticación y tenant:**
  - `Authorization: Bearer <JWT>` *(o `x-api-key: <JWT>` por compatibilidad)*
  - `x-repository-id: <ID_REPOSITORIO>` *(opcional, para aislamiento multi-tenant)*

---

## Scripts Disponibles

- `npm run dev`: inicia en desarrollo con `nodemon`.
- `npm run typecheck`: valida tipos estrictos con `tsc --noEmit`.
- `npm run build`: compila a `build/` y copia `src/assets` → `build/assets`.
- `npm start`: ejecuta `node build/index.js`.
- `npm test`: ejecuta pruebas unitarias e integración con Jest ESM.
- `npm run inspect`: abre MCP Inspector contra `http://localhost:3001/mcp`.

---

## Catálogo de Herramientas (`oberon_*`)

### Funcionalidades y Registros Dinámicos
- `oberon_functionalities_list` — Busca definiciones de funcionalidades (soporta `exportToExcel`).
- `oberon_functionalities_find_by_name` — Obtiene `_id` y estructura de una funcionalidad por nombre.
- `oberon_records_search` — Consulta registros con filtros planos por título, fechas nativas (`between`, `gte`, `lte`) y `exportToExcel`.
- `oberon_records_get` — Obtiene un registro específico (`GET :id/:itemId`).
- `oberon_records_hierarchy` — Consulta relaciones padre/hijo de un registro (`GET :id/:itemId/hierarchy`).
- `oberon_records_group_summary` — Agrupa y cuenta registros por campo (`POST findGrouped/:id`).
- `oberon_records_group_items` — Lista los registros paginados de un grupo (`POST findGroupRecords/:id`).
- `oberon_records_create` — Crea un registro en una funcionalidad (`POST :id`).
- `oberon_records_update` — Actualiza un registro existente (`PUT :id/:itemId`).
- `oberon_records_module_users` — Lista usuarios distintos en un campo de usuario de una funcionalidad.

### Proyectos, Sedes y Arquitectura
- `oberon_project_context` — Compone el contexto, segmentos y grafo relacional de un proyecto desde `Back_360`.
- `oberon_projects_list` — Lista proyectos configurados.
- `oberon_projects_segments` — Lista segmentos de un proyecto.
- `oberon_locations_allowed` — Lista sedes autorizadas para el usuario actual.

### Usuarios, Clientes, Roles y Permisos
- `oberon_users_list`, `oberon_users_get`, `oberon_users_by_role`, `oberon_users_check_exists`, `oberon_users_create`, `oberon_users_update`
- `oberon_clients_list`, `oberon_clients_get`, `oberon_clients_locations`
- `oberon_roles_list`, `oberon_roles_get`, `oberon_roles_modules`
- `oberon_permissions_list`, `oberon_permissions_get`

### Telemetría y Mensajería
- `oberon_vehicle_temperature_status` — Lecturas recientes/históricas vía Mapa Operativo (`OperationalMapController`).
- `oberon_vehicle_gps_status` — Estado y última ubicación GPS vía Mapa Operativo.
- `oberon_whatsapp_send` — Envío de WhatsApp vía `Back_360` (`/core/whatsapp-message/sendWhatsapp`).

---

## Resources & Prompts MCP

- **Resources:** `oberon://context/ecosystem`, `oberon://context/schema-functionalities`, `oberon://guides/advanced-filters`
- **Resource Templates:** `oberon://skills/{skillId}`, `oberon://functionalities/{id}/schema`
- **Prompts:** `create_user_workflow`, `query_functionality_records`, `analyze_project_architecture`
