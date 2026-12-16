# Skill: Crear o Editar Funcionalidad Dinámica en Oberon 360

Guía paso a paso para diseñar, validar (`dryRun`), crear/actualizar y publicar en el menú una funcionalidad dinámica (`IFuncionalidad`) en Oberon 360 sin corromper esquemas ni datos existentes.

## Flujo Obligatorio del Skill

### Paso 1: Verificar Ambiente y Leer Especificación Técnica

1. **Ambiente seguro por defecto:** Recomienda siempre probar y validar primero en **QA** (`/mcp/qa`) antes de replicar en Producción (`/mcp/prod`).
2. Lee el recurso `oberon://context/functionality-builder-spec` para consultar los **21 tipos reales** de `IParametro` (`text`, `textarea`, `number`, `email`, `phone`, `checkbox`, `date`, `time`, `date-time`, `desplegable-personalizado`, `desplegable-automatico`, `file`, `firma`, `ubication`, `icon`, `users`, `formula`, `JOIN`, `module`, `geofence`, `Rol`), sus reglas específicas y el formato `FormLayout` de 12 columnas.

### Paso 2: Resolver Proyecto y Segmento Reales

Todo módulo dinámico necesita un `projectId` y un `segmentId` válidos para construir `location` y `structureLocation` (`"<projectId>/<segmentId>/<nombre>"`).

1. Llama a `oberon_projects_list` para obtener el `id` del proyecto (si no existe, puedes usar `oberon_projects_types` + `oberon_projects_create` tras confirmar con el usuario).
2. Llama a `oberon_projects_segments` con `projectId` para obtener el `segmentId` destino (si el segmento no existe, créalo con `oberon_projects_create_segment` previa confirmación).

### Paso 3: Resolver Referencias entre Módulos (si aplica)

Si algún input solicitado es relacional (`desplegable-automatico`, `JOIN` o `module`):

1. Busca el módulo destino con `oberon_functionalities_find_by_name` (o `oberon_project_context`) para obtener su `_id` exacto y el `columnId` de su campo principal (`viewConfig.labelKey` o `JOINValue`).
2. Recuerda que todo campo `JOIN` debe indicar en `JOINField` el **título exacto** de un campo `desplegable-automatico` presente en el mismo módulo, y en `JOINValue` el `columnId` del módulo relacionado.

### Paso 4: Validar con `dryRun: true` y Pedir Confirmación

**NUNCA** ejecutes `oberon_functionalities_create` ni `oberon_functionalities_update` con `dryRun: false` directamente sin previsualizar antes:

1. Para **creación**: invoca `oberon_functionalities_create` con `dryRun: true`.
2. Para **edición de módulo existente**:
   - Primero consulta `oberon_functionalities_find_by_name` (u `oberon://functionalities/{id}/schema`) y `oberon_functionalities_associated_records`.
   - Luego invoca `oberon_functionalities_update` con `dryRun: true` (el servidor preserva `columnId`s y configuración avanzada, y bloquea eliminación/cambio de tipo si hay registros asociados salvo `forzarCambiosConDatos: true`).
3. Presenta al usuario una tabla clara con: Proyecto/Segmento, `moduleType`, `name`, `location`, `structureLocation`, tabla de campos (`titulo`, `tipo`, `obligatorio`, detalles/opciones/módulo enlazado) y distribución de secciones/filas (`layout`).
4. Pide confirmación explícita al usuario antes de guardar.

### Paso 5: Crear o Actualizar y Verificar

1. Tras confirmación del usuario, ejecuta nuevamente `oberon_functionalities_create` (o `oberon_functionalities_update`) con `dryRun: false`.
2. Verifica leyendo la definición persistida con `oberon_functionalities_find_by_name` y reporta al usuario el `_id` (MongoDB), `moduleId` (SQL), `structureLocation` y `location`.

### Paso 6: Publicar en Menú de Cliente y Roles (Opcional)

Crear la funcionalidad la registra en el proyecto/segmento, pero para que aparezca en el menú lateral de los usuarios de un cliente/rol específicos:

1. Obtén el `clientId` (`oberon_clients_list`) y el `roleId` (`oberon_roles_list`).
2. Ejecuta `oberon_clients_assign_module` con `{ clientId, moduleId }` para obtener el `moduleProjectClientId`.
3. Consulta los IDs de permisos con `oberon_permissions_list` (ver, crear, editar, eliminar, etc.).
4. Ejecuta `oberon_roles_assign_module` con `{ moduleProjectClientId, roleId, permissionsByRol }` (y/o `oberon_roles_assign_permission` para permisos adicionales).
