# Guía Definitiva de Filtros Avanzados en Oberon 360

Esta guía describe el formato exacto de los filtros aceptados por las herramientas `oberon_records_search`, `oberon_records_group_summary` y `oberon_records_group_items`.

---

## 1. Regla Principal: Objeto Plano por Título de Campo

Cuando invoques herramientas de registros en este servidor MCP, pasa `filtro` como un **objeto JSON plano** usando los **títulos visibles** de los campos (o su `columnId` si ya lo conoces).

**NO** envuelvas el filtro dentro de `{ "filters": { "columns": [...] } }`. El servidor MCP traduce automáticamente los títulos a `columnId` y empaqueta la estructura que consume `Back_360`.

Ejemplo correcto:

```json
{
  "ESTADO": { "equals": "Activo" },
  "FECHA ENTRADA": { "between": ["2026-01-01", "2026-01-31"] }
}
```

---

## 2. Operadores Permitidos (`Back_360` Nativo)

| Operador | Tipo de campo | Descripción | Ejemplo |
| :--- | :--- | :--- | :--- |
| `equals` | Texto, Número, Fecha, Relación | Igualdad exacta (para fechas `YYYY-MM-DD` cubre todo el día) | `{ "PLACA": { "equals": "ABC123" } }` |
| `notEquals` | Todos | Distinto al valor indicado | `{ "ESTADO": { "notEquals": "Archivado" } }` |
| `contains` / `term` | Texto, Relación (`join`) | Contiene subcadena (insensible a mayúsculas/minúsculas) | `{ "OBSERVACION": { "contains": "novedad" } }` |
| `startsWith` | Texto | Empieza por el prefijo indicado | `{ "CODIGO": { "startsWith": "OT-" } }` |
| `endsWith` | Texto | Termina con el sufijo indicado | `{ "ARCHIVO": { "endsWith": ".pdf" } }` |
| `gt` / `gte` | Número, Fecha | Mayor que / Mayor o igual que | `{ "TOTAL": { "gte": 100 } }` |
| `lt` / `lte` | Número, Fecha | Menor que / Menor o igual que | `{ "FECHA": { "lte": "2026-06-30" } }` |
| `between` | Número, Fecha | Rango inclusivo `[desde, hasta]` (MongoDB nativo) | `{ "FECHA ENTRADA": { "between": ["2026-01-01", "2026-01-31"] } }` |
| `in` / `nin` | Texto, Número, Relación | Pertenece / No pertenece a la lista | `{ "ESTADO": { "in": ["Abierto", "En Proceso"] } }` |
| `exists` | Todos | Verifica si el campo existe en el documento | `{ "CIERRE": { "exists": false } }` |

---

## 3. Operadores Lógicos (`$and`, `$or`, `$nor`, `operador`)

Puedes combinar múltiples condiciones con `$and`, `$or` o `$nor`:

```json
{
  "$or": [
    {
      "$and": [
        { "ESTADO": { "equals": "Abierto" } },
        { "PRIORIDAD": { "gte": 4 } }
      ]
    },
    { "RESPONSABLE": { "contains": "Juan" } }
  ]
}
```

También puedes usar el parámetro de herramienta `operador: "OR"` cuando quieras unir condiciones con `OR` a nivel superior.

---

## 4. Campos de Relación (`join`, `desplegable-automatico`, `module`, `users`)

En `Back_360`, los campos de relación suelen almacenarse como objeto `{ "label": "Texto visible", "value": "ID_RELACIONADO" }` o como ID directo:

- Con `contains`, `term` o `equals`, `Back_360` evalúa automáticamente tanto el campo raíz como `.label` y `.value`.
- Si conoces el `_id` del registro relacionado (consultando primero el módulo enlazado en `parametros[].selectedModule` o `referencia`), usar `equals` con ese `_id` es la búsqueda más precisa.

---

## 5. Recomendación de Rendimiento y Resúmenes

- Para obtener **conteos o totales por grupo** (ej. cantidad de registros por estado, cliente o zona), usa `oberon_records_group_summary` pasando `groupBy: "<Título del campo>"` en lugar de descargar miles de filas.
- Si una consulta supera ~20 registros y el usuario requiere análisis tabular, activa `exportToExcel: true` en `oberon_records_search` para obtener un archivo `.xlsx` en Azure Blob Storage con URL SAS temporal.
