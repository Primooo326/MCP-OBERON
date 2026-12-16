# Skill: Crear Usuario en Oberon 360

Guía paso a paso para crear un nuevo usuario en el ecosistema Oberon 360 usando las herramientas MCP actuales.

## Flujo del Skill

### Paso 1: Obtener Roles Disponibles

Antes de crear un usuario, debes conocer los roles disponibles para asignar `rolId`.

1. Llama a `oberon_roles_list` (puedes filtrar por `terminoBusqueda` o por `clientId`).
2. Presenta al usuario los roles obtenidos con su `id` / `_id`, `name` y `label`, y confirma cuál desea asignar.

### Paso 2: Obtener Sedes / Ubicaciones Autorizadas

El usuario requiere al menos una ubicación (`locations`) asignada.

1. Si el usuario no conoce los IDs de las ubicaciones, llama a `oberon_clients_locations` (o `oberon_locations_allowed`) para listar clientes y sus sedes disponibles.
2. Confirma con el usuario los IDs de ubicación (`locationId`) a asignar.

### Paso 3: Solicitar y Validar Datos del Usuario

Solicita al usuario los datos requeridos:

| Campo | Requerido | Descripción | Ejemplo |
| :--- | :--- | :--- | :--- |
| `name` | Sí | Nombre completo del usuario | `"Juan Pérez García"` |
| `username` | Sí | Nombre de usuario único para login (sin espacios) | `"juan.perez"` |
| `email` | Sí | Correo electrónico válido | `"juan@ejemplo.com"` |
| `rolId` | Sí | ID numérico del rol seleccionado en Paso 1 | `2` |
| `locations` | Sí | Lista de IDs de ubicaciones a asignar | `["loc_id_1"]` |
| `numeroIdentificacion` | Opcional / Recomendado | Documento de identidad | `"1234567890"` |
| `cellphone` | Opcional | Número celular con código de país sin `+` | `"573001234567"` |
| `observations` | Opcional | Observaciones del usuario | `"Usuario operativo"` |

Antes de crear, llama a `oberon_users_check_exists` con `username` para confirmar que no esté ocupado.

### Paso 4: Confirmar y Crear el Usuario

Presenta un resumen de los datos al usuario y, tras su confirmación, ejecuta `oberon_users_create`.

### Paso 5: Manejo de Respuesta

- Si `success: true`, muestra los datos confirmados del usuario creado.
- Si ocurre error (ej. `username` o `email` duplicado, `rolId` o `locations` inválidos), explica el motivo y solicita la corrección específica.
