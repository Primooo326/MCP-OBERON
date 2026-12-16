export interface FunctionalityParamDef {
    columnId: string;
    titulo: string;
    tipo?: string;
    selectedModule?: string;
    referencia?: string;
    [key: string]: unknown;
}

export interface FieldMaps {
    titleToIdMap: Map<string, string>;
    normalizedTitleToIdMap: Map<string, string>;
    idToTitleMap: Map<string, string>;
    fieldsMap: Record<string, string>;
}

function normalizeTitle(title: string): string {
    return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Construye mapas bidireccionales entre títulos visibles de campos y columnId inmutables.
 */
export function buildFieldMaps(parametros: FunctionalityParamDef[] = []): FieldMaps {
    const titleToIdMap = new Map<string, string>();
    const normalizedTitleToIdMap = new Map<string, string>();
    const idToTitleMap = new Map<string, string>();

    for (const p of parametros) {
        if (!p?.columnId) continue;
        const titulo = p.titulo ?? p.columnId;
        titleToIdMap.set(titulo, p.columnId);
        normalizedTitleToIdMap.set(normalizeTitle(titulo), p.columnId);
        idToTitleMap.set(p.columnId, titulo);
    }

    return {
        titleToIdMap,
        normalizedTitleToIdMap,
        idToTitleMap,
        fieldsMap: Object.fromEntries(idToTitleMap.entries()),
    };
}

/**
 * Resuelve un nombre o título de campo a su columnId correspondiente.
 * Si ya es un columnId válido o un campo del sistema (_id, _insert_date, etc.), lo conserva.
 */
export function resolveFieldKey(key: string, maps: FieldMaps): string {
    if (maps.idToTitleMap.has(key)) {
        return key;
    }
    const exact = maps.titleToIdMap.get(key);
    if (exact) {
        return exact;
    }
    const normalized = maps.normalizedTitleToIdMap.get(normalizeTitle(key));
    if (normalized) {
        return normalized;
    }
    return key;
}

/**
 * Traduce recursivamente un objeto de filtro plano (claves por título de campo -> columnId).
 * Preserva operadores lógicos ($and, $or, $nor) y delega rangos de fecha y campos join
 * directamente al motor nativo buildFx.ts de Back_360 sin filtrar en memoria.
 */
export function translateFilterKeys(filterObj: unknown, maps: FieldMaps): unknown {
    if (filterObj === null || typeof filterObj !== 'object') {
        return filterObj;
    }

    if (Array.isArray(filterObj)) {
        return filterObj.map((item) => translateFilterKeys(item, maps));
    }

    const source = filterObj as Record<string, unknown>;
    const translated: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(source)) {
        if (key.startsWith('$')) {
            translated[key] = translateFilterKeys(value, maps);
            continue;
        }

        const resolvedKey = resolveFieldKey(key, maps);
        translated[resolvedKey] = value;
    }

    return translated;
}

/**
 * Traduce las claves de un objeto de datos de registro (para creación/actualización)
 * de títulos visibles a columnId cuando hay coincidencia en la definición.
 */
export function translateRecordPayloadKeys(
    payload: Record<string, unknown>,
    maps: FieldMaps
): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(payload)) {
        out[resolveFieldKey(key, maps)] = value;
    }
    return out;
}

/**
 * Mapea los columnId de un registro a sus títulos legibles para exportación a Excel.
 */
export function mapRecordColumnsToTitles(
    record: Record<string, unknown>,
    fieldsMap: Record<string, string>
): Record<string, unknown> {
    const mapped: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(record)) {
        mapped[fieldsMap[key] || key] = val;
    }
    return mapped;
}
