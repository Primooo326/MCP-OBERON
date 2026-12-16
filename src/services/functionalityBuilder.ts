import crypto from 'node:crypto';

export const VALID_PARAM_TYPES = [
    'text',
    'textarea',
    'number',
    'email',
    'phone',
    'checkbox',
    'date',
    'time',
    'date-time',
    'desplegable-personalizado',
    'desplegable-automatico',
    'file',
    'firma',
    'ubication',
    'icon',
    'users',
    'formula',
    'JOIN',
    'module',
    'geofence',
    'Rol',
] as const;

export type ParamType = (typeof VALID_PARAM_TYPES)[number];

export const PARAM_TYPE_ALIASES: Record<string, ParamType> = {
    texto: 'text',
    string: 'text',
    parrafo: 'textarea',
    párrafo: 'textarea',
    paragraph: 'textarea',
    numero: 'number',
    número: 'number',
    int: 'number',
    float: 'number',
    decimal: 'number',
    correo: 'email',
    telefono: 'phone',
    teléfono: 'phone',
    tel: 'phone',
    boolean: 'checkbox',
    bool: 'checkbox',
    fecha: 'date',
    hora: 'time',
    datetime: 'date-time',
    'fecha-hora': 'date-time',
    select: 'desplegable-personalizado',
    dropdown: 'desplegable-personalizado',
    enum: 'desplegable-personalizado',
    desplegable: 'desplegable-personalizado',
    relation: 'desplegable-automatico',
    reference: 'desplegable-automatico',
    lookup: 'desplegable-automatico',
    relacion: 'desplegable-automatico',
    relación: 'desplegable-automatico',
    archivo: 'file',
    attachment: 'file',
    signature: 'firma',
    ubicacion: 'ubication',
    ubicación: 'ubication',
    location: 'ubication',
    icono: 'icon',
    user: 'users',
    usuario: 'users',
    usuarios: 'users',
    fórmula: 'formula',
    join: 'JOIN',
    modulo: 'module',
    módulo: 'module',
    modules: 'module',
    geocerca: 'geofence',
    rol: 'Rol',
    role: 'Rol',
    roles: 'Rol',
};

export const SYSTEM_COLUMN_IDS = new Set([
    '_insert_date',
    '_insert_user_id',
    '_update_user_id',
    '_place',
    '_workflow_status',
    '_id',
]);

export const VALID_FILE_EXTENSIONS = ['png', 'jpg', 'pdf', 'docx', 'mp4', 'xlsx', 'xls', 'csv'] as const;
export const VALID_CURRENCY_TYPES = ['COP', 'USD', 'EUR', 'GBP'] as const;
export const VALID_USERS_TYPES = ['list', 'list-multiple', 'automatic'] as const;
export const VALID_REQUIRE_TYPES = [
    'descripcion',
    'descripcion-obligatoria',
    'evidencia',
    'evidencia-obligatoria',
] as const;

export const DEFAULT_DATE_FORMAT_BY_TYPE: Record<'date' | 'time' | 'date-time', string> = {
    date: 'dd/mm/yyyy',
    'date-time': 'dd/mm/yyyy hh:mm',
    time: 'hh:mm',
};

export const FULL_WIDTH_PARAM_TYPES = new Set<string>([
    'textarea',
    'file',
    'firma',
    'ubication',
    'geofence',
]);

export const MODULE_TYPE_NAMES: Record<number, string> = {
    1: 'Parametrización',
    2: 'Gestión',
    3: 'Autorización',
    4: 'Power BI',
    5: 'Dashboard',
    6: 'Integración',
};

export interface FieldOptionInput {
    value: string;
    label?: string;
}

export interface FieldInputSpec {
    columnId?: string;
    titulo: string;
    tipo: string;
    icon?: string;
    obligatorio?: boolean;
    minLength?: string | number;
    maxLength?: string | number;
    referencia?: string;
    displayField?: string;
    firstValue?: string | number | boolean;
    blockEdition?: boolean;
    visible?: boolean;
    description?: string;
    opciones?: Array<string | FieldOptionInput>;
    selectedModule?: string;
    multiple?: boolean;
    viewConfig?: {
        tableKeys?: string[];
        labelKey?: string;
        cardConfig?: string;
    };
    JOINField?: string;
    JOINValue?: string;
    accept?: string[];
    usersType?: 'list' | 'list-multiple' | 'automatic';
    dateFormat?: string;
    chackboxAutomatic?: boolean;
    chackboxCaducable?: boolean;
    chackboxMayorActual?: boolean;
    requireType?: string;
    isCurrency?: boolean;
    currencyType?: 'COP' | 'USD' | 'EUR' | 'GBP';
    wholeRounding?: boolean;
    singleField?: boolean;
    autoincremental?: boolean;
    autoincrementConfig?: {
        start?: number;
        step?: number;
        prefix?: Record<string, unknown>;
        suffix?: Record<string, unknown>;
    };
    markerColor?: string;
    geofence?: boolean;
    valueFormula?: string;
    rolesDefault?: string;
    conditionColumn?: string;
    conditionOperator?: string;
    conditionValue?: string;
    valueFromField?: boolean;
    limitChildRecords?: Record<string, unknown>;
}

export interface IParametroPayload {
    columnId: string;
    titulo: string;
    tipo: ParamType;
    icon: string;
    obligatorio: boolean;
    minLength: string;
    maxLength: string;
    referencia: string;
    displayField: string;
    firstValue: string;
    blockEdition: boolean;
    visible: boolean;
    [key: string]: unknown;
}

export interface FormLayoutColumn {
    id: string;
    width: number;
    showBorder: boolean;
    content: {
        kind: 'param';
        paramId: string;
        paramTitulo: string;
        paramTipo: string;
    };
}

export interface FormLayoutRow {
    id: string;
    showBorder: boolean;
    columns: FormLayoutColumn[];
}

export interface FormLayoutSection {
    id: string;
    title: string;
    showTitle: boolean;
    showBorder: boolean;
    rows: FormLayoutRow[];
}

export interface FormLayout {
    sections: FormLayoutSection[];
}

export interface LayoutSectionSpec {
    title: string;
    showTitle?: boolean;
    showBorder?: boolean;
    fields: string[];
}

export interface ModuleStateInput {
    name: string;
    color?: string;
}

export interface StateTransitionInput {
    id?: string;
    fromState: string;
    toState: string;
    roles?: string[];
    visibility?: Array<'No gestionados' | 'Gestionado'>;
    color?: string;
    executionMethod?: Record<string, unknown>;
    protocolsConfig?: Record<string, unknown>;
    conditions?: unknown[];
    conditionsOperator?: 'and' | 'or';
}

export interface UniqueIndexInput {
    name?: string;
    columns: string[];
    status?: boolean;
}

export interface ProjectRef {
    id: number | string;
    name: string;
}

export interface SegmentRef {
    id: number | string;
    name: string;
}

export interface CreateFunctionalitySpec {
    name: string;
    description: string;
    moduleType?: number;
    available?: 'Web' | 'Móvil' | 'Web y Móvil';
    icon?: string;
    discriminatedLocation?: boolean;
    inheritParentLocation?: boolean;
    onlyForm?: boolean;
    hideFromMenu?: boolean;
    assignUser?: boolean;
    entryAndExitValidation?: boolean;
    autoUpdateDependentRecords?: boolean;
    versionControl?: boolean;
    requireFaceIdValidation?: boolean;
    requireTagValidation?: boolean;
    selectedModuleP?: string;
    selectedModuleC?: string;
    inputs: FieldInputSpec[];
    secciones?: LayoutSectionSpec[];
    moduleStates?: Array<string | ModuleStateInput>;
    stateTransitions?: StateTransitionInput[];
    uniqueIndexes?: UniqueIndexInput[];
    selectRoles?: string[];
}

export interface UpdateFunctionalityPatch {
    name?: string;
    description?: string;
    icon?: string;
    available?: 'Web' | 'Móvil' | 'Web y Móvil';
    discriminatedLocation?: boolean;
    inheritParentLocation?: boolean;
    onlyForm?: boolean;
    hideFromMenu?: boolean;
    assignUser?: boolean;
    agregarCampos?: FieldInputSpec[];
    actualizarCampos?: Array<Partial<FieldInputSpec> & { target?: string; columnId?: string; titulo?: string }>;
    eliminarCampos?: string[];
    secciones?: LayoutSectionSpec[];
    regenerarLayout?: boolean;
    moduleStates?: Array<string | ModuleStateInput>;
    stateTransitions?: StateTransitionInput[];
    uniqueIndexes?: UniqueIndexInput[];
    selectRoles?: string[];
    forzarCambiosConDatos?: boolean;
}

let columnCounter = 0;

function makeLayoutId(prefix: string): string {
    return `${prefix}_${crypto.randomBytes(4).toString('hex').slice(0, 7)}`;
}

/**
 * Replica Front_360/src/utils/columnId.tsx garantizando longitud 10 y ausencia de colisiones
 * con columnas existentes y columnas reservadas de sistema.
 */
export function generateColumnId(existingIds: Set<string>): string {
    let candidate = '';
    do {
        const timestamp = Date.now().toString(16).slice(-6);
        const counterHex = (columnCounter++ % 256).toString(16).padStart(2, '0');
        const randomChars = crypto.randomBytes(2).toString('hex').slice(0, 2);
        candidate = (timestamp + counterHex + randomChars).slice(0, 10);
    } while (existingIds.has(candidate) || SYSTEM_COLUMN_IDS.has(candidate));

    existingIds.add(candidate);
    return candidate;
}

const VALID_TYPE_MAP = new Map<string, ParamType>(
    VALID_PARAM_TYPES.map((t) => [t.toLowerCase(), t])
);

export function normalizeParamType(rawType: string): ParamType {
    const trimmed = String(rawType ?? '').trim();
    if (!trimmed) {
        throw new Error(
            `El tipo de campo es obligatorio. Tipos soportados: ${VALID_PARAM_TYPES.join(', ')}`
        );
    }
    const lower = trimmed.toLowerCase();
    const exact = VALID_TYPE_MAP.get(lower);
    if (exact) return exact;

    const alias = PARAM_TYPE_ALIASES[lower];
    if (alias) return alias;

    throw new Error(
        `Tipo de campo inválido "${rawType}". Tipos válidos de Oberon 360: ${VALID_PARAM_TYPES.join(', ')}`
    );
}

function normalizeOptions(
    rawOptions?: Array<string | FieldOptionInput>
): Array<{ value: string; label: string }> {
    if (!Array.isArray(rawOptions)) return [];
    const seen = new Set<string>();
    const result: Array<{ value: string; label: string }> = [];

    for (const item of rawOptions) {
        const value =
            typeof item === 'string' ? item.trim() : String(item?.value ?? item?.label ?? '').trim();
        const label =
            typeof item === 'string' ? item.trim() : String(item?.label ?? item?.value ?? '').trim();
        if (!value || seen.has(value)) continue;
        seen.add(value);
        result.push({ value, label: label || value });
    }
    return result;
}

function validateAndFormatSingleParam(
    input: FieldInputSpec,
    existingIds: Set<string>
): IParametroPayload {
    const titulo = String(input.titulo ?? '').trim();
    if (!titulo) {
        throw new Error('Cada campo debe tener un "titulo" no vacío.');
    }

    const tipo = normalizeParamType(input.tipo);

    let columnId = String(input.columnId ?? '').trim();
    if (!columnId || existingIds.has(columnId) || SYSTEM_COLUMN_IDS.has(columnId)) {
        columnId = generateColumnId(existingIds);
    } else {
        existingIds.add(columnId);
    }

    const param: IParametroPayload = {
        columnId,
        titulo,
        tipo,
        icon: input.icon ?? '',
        obligatorio: Boolean(input.obligatorio ?? false),
        minLength: input.minLength !== undefined ? String(input.minLength) : '',
        maxLength: input.maxLength !== undefined ? String(input.maxLength) : '',
        referencia: input.referencia ?? '',
        displayField: input.displayField ?? '',
        firstValue: input.firstValue !== undefined ? String(input.firstValue) : '',
        blockEdition: Boolean(input.blockEdition ?? false),
        visible: input.visible ?? true,
        ...(input.description ? { description: input.description } : {}),
    };

    switch (tipo) {
        case 'desplegable-personalizado': {
            const opciones = normalizeOptions(input.opciones);
            if (opciones.length === 0) {
                throw new Error(
                    `El campo "${titulo}" de tipo "desplegable-personalizado" requiere al menos una opción en "opciones".`
                );
            }
            param.opciones = opciones;
            break;
        }
        case 'desplegable-automatico': {
            const selectedModule = String(input.selectedModule ?? '').trim();
            if (!selectedModule) {
                throw new Error(
                    `El campo "${titulo}" de tipo "desplegable-automatico" requiere "selectedModule" (_id del módulo relacionado).`
                );
            }
            param.selectedModule = selectedModule;
            if (input.multiple !== undefined) param.multiple = Boolean(input.multiple);
            if (input.viewConfig) {
                param.viewConfig = {
                    tableKeys: input.viewConfig.tableKeys ?? [],
                    labelKey: input.viewConfig.labelKey ?? '',
                    cardConfig: input.viewConfig.cardConfig ?? '',
                };
            }
            if (input.conditionColumn) param.conditionColumn = input.conditionColumn;
            if (input.conditionOperator) param.conditionOperator = input.conditionOperator;
            if (input.conditionValue !== undefined) param.conditionValue = input.conditionValue;
            if (input.valueFromField !== undefined) param.valueFromField = input.valueFromField;
            if (input.limitChildRecords) param.limitChildRecords = input.limitChildRecords;
            break;
        }
        case 'JOIN': {
            const joinField = String(input.JOINField ?? '').trim();
            const joinValue = String(input.JOINValue ?? '').trim();
            if (!joinField || !joinValue) {
                throw new Error(
                    `El campo "${titulo}" de tipo "JOIN" requiere "JOINField" (título del campo desplegable-automatico) y "JOINValue" (columnId del módulo destino).`
                );
            }
            param.JOINField = joinField;
            param.JOINValue = joinValue;
            if (input.selectedModule) param.selectedModule = String(input.selectedModule).trim();
            break;
        }
        case 'file': {
            const rawAccept =
                Array.isArray(input.accept) && input.accept.length > 0
                    ? input.accept
                    : ['png', 'jpg', 'pdf'];
            const normalizedAccept = rawAccept.map((ext) => String(ext).toLowerCase().replace(/^\./, ''));
            for (const ext of normalizedAccept) {
                if (!VALID_FILE_EXTENSIONS.includes(ext as (typeof VALID_FILE_EXTENSIONS)[number])) {
                    throw new Error(
                        `Extensión "${ext}" inválida en campo "${titulo}". Extensiones permitidas: ${VALID_FILE_EXTENSIONS.join(', ')}`
                    );
                }
            }
            const maxFiles = input.maxLength !== undefined && input.maxLength !== '' ? Number(input.maxLength) : 3;
            if (!Number.isInteger(maxFiles) || maxFiles < 1 || maxFiles > 10) {
                throw new Error(
                    `El campo "${titulo}" (file) requiere "maxLength" entero entre 1 y 10 (recibido: ${input.maxLength}).`
                );
            }
            param.accept = normalizedAccept;
            param.maxLength = String(maxFiles);
            break;
        }
        case 'users': {
            const usersType = input.usersType ?? 'list';
            if (!VALID_USERS_TYPES.includes(usersType)) {
                throw new Error(
                    `usersType inválido "${usersType}" en campo "${titulo}". Valores válidos: ${VALID_USERS_TYPES.join(', ')}`
                );
            }
            param.usersType = usersType;
            break;
        }
        case 'date':
        case 'time':
        case 'date-time': {
            param.dateFormat = input.dateFormat || DEFAULT_DATE_FORMAT_BY_TYPE[tipo];
            if (input.chackboxAutomatic !== undefined) {
                param.chackboxAutomatic = Boolean(input.chackboxAutomatic);
            }
            if (input.chackboxCaducable !== undefined) {
                param.chackboxCaducable = Boolean(input.chackboxCaducable);
            }
            if (input.chackboxMayorActual !== undefined) {
                param.chackboxMayorActual = Boolean(input.chackboxMayorActual);
            }
            break;
        }
        case 'number': {
            if (input.isCurrency) {
                const currencyType = input.currencyType ?? 'COP';
                if (!VALID_CURRENCY_TYPES.includes(currencyType)) {
                    throw new Error(
                        `currencyType inválido "${currencyType}" en campo "${titulo}". Valores válidos: ${VALID_CURRENCY_TYPES.join(', ')}`
                    );
                }
                param.isCurrency = true;
                param.currencyType = currencyType;
            }
            if (input.wholeRounding !== undefined) param.wholeRounding = Boolean(input.wholeRounding);
            if (input.singleField !== undefined) param.singleField = Boolean(input.singleField);
            if (input.autoincremental) {
                const start = Number(input.autoincrementConfig?.start ?? 1);
                const step = Math.max(1, Number(input.autoincrementConfig?.step ?? 1));
                param.autoincremental = true;
                param.autoincrementConfig = {
                    start,
                    step,
                    nextAutoincrementValue: start,
                };
                param.nextAutoincrementValue = start;
            }
            break;
        }
        case 'checkbox': {
            if (input.chackboxAutomatic) {
                param.chackboxAutomatic = true;
                param.firstValue =
                    input.firstValue !== undefined ? String(input.firstValue) : 'false';
            }
            if (input.requireType) {
                if (
                    !VALID_REQUIRE_TYPES.includes(
                        input.requireType as (typeof VALID_REQUIRE_TYPES)[number]
                    )
                ) {
                    throw new Error(
                        `requireType inválido "${input.requireType}" en campo "${titulo}". Valores válidos: ${VALID_REQUIRE_TYPES.join(', ')}`
                    );
                }
                param.requireType = input.requireType;
            }
            break;
        }
        case 'ubication': {
            const hex = String(input.markerColor ?? '').trim();
            param.markerColor = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex) ? hex : '#000000';
            if (input.geofence !== undefined) param.geofence = Boolean(input.geofence);
            break;
        }
        case 'formula': {
            const expr = String(input.valueFormula ?? '').trim();
            if (!expr) {
                throw new Error(
                    `El campo "${titulo}" de tipo "formula" requiere "valueFormula" no vacío.`
                );
            }
            param.valueFormula = expr;
            break;
        }
        case 'Rol': {
            const opciones = normalizeOptions(input.opciones);
            if (opciones.length > 0) param.opciones = opciones;
            if (input.rolesDefault) param.rolesDefault = input.rolesDefault;
            break;
        }
        case 'text':
        case 'email':
        case 'phone': {
            if (input.singleField !== undefined) param.singleField = Boolean(input.singleField);
            if (tipo === 'text' && input.autoincremental) {
                const start = Number(input.autoincrementConfig?.start ?? 1);
                const step = Math.max(1, Number(input.autoincrementConfig?.step ?? 1));
                param.autoincremental = true;
                param.autoincrementConfig = {
                    start,
                    step,
                    ...(input.autoincrementConfig?.prefix
                        ? { prefix: input.autoincrementConfig.prefix }
                        : {}),
                    ...(input.autoincrementConfig?.suffix
                        ? { suffix: input.autoincrementConfig.suffix }
                        : {}),
                    nextAutoincrementValue: start,
                };
                param.nextAutoincrementValue = start;
            }
            break;
        }
        default: {
            if (input.selectedModule) param.selectedModule = String(input.selectedModule).trim();
            if (input.opciones) param.opciones = normalizeOptions(input.opciones);
            break;
        }
    }

    return param;
}

/**
 * Construye y valida un arreglo de IParametro evitando títulos y columnId duplicados,
 * validando dependencias entre JOIN y desplegable-automatico.
 */
export function buildParametros(
    inputs: FieldInputSpec[],
    existingParams: IParametroPayload[] = []
): IParametroPayload[] {
    if (!Array.isArray(inputs) || inputs.length === 0) {
        throw new Error('Debe especificar al menos un campo en "inputs".');
    }

    const existingIds = new Set<string>(
        existingParams.map((p) => String(p.columnId ?? '')).filter(Boolean)
    );
    const existingTitles = new Set<string>(
        existingParams.map((p) => String(p.titulo ?? '').trim().toLowerCase()).filter(Boolean)
    );

    const built: IParametroPayload[] = [];
    for (const input of inputs) {
        const titleNorm = String(input.titulo ?? '').trim().toLowerCase();
        if (existingTitles.has(titleNorm)) {
            throw new Error(`El título de campo "${input.titulo}" está duplicado en la funcionalidad.`);
        }
        existingTitles.add(titleNorm);
        built.push(validateAndFormatSingleParam(input, existingIds));
    }

    // Segunda pasada: enlazar cada JOIN al desplegable-automatico padre
    const allParams = [...existingParams, ...built];
    for (const param of built) {
        if (param.tipo === 'JOIN') {
            const joinFieldTitle = String(param.JOINField ?? '').trim();
            const parentAuto = allParams.find(
                (p) =>
                    p.tipo === 'desplegable-automatico' &&
                    String(p.titulo ?? '').trim().toLowerCase() === joinFieldTitle.toLowerCase()
            );
            if (!parentAuto) {
                throw new Error(
                    `El campo JOIN "${param.titulo}" referencia JOINField="${joinFieldTitle}", pero no existe ningún campo "desplegable-automatico" con ese título en el módulo.`
                );
            }
            param.JOINField = parentAuto.titulo;
            if (!param.selectedModule && parentAuto.selectedModule) {
                param.selectedModule = parentAuto.selectedModule;
            }
        }
    }

    return built;
}

function layoutRowsForParams(params: IParametroPayload[]): FormLayoutRow[] {
    const rows: FormLayoutRow[] = [];
    let pendingHalf: IParametroPayload | null = null;

    const flushHalf = () => {
        if (!pendingHalf) return;
        rows.push({
            id: makeLayoutId('row'),
            showBorder: false,
            columns: [
                {
                    id: makeLayoutId('col'),
                    width: 12,
                    showBorder: false,
                    content: {
                        kind: 'param',
                        paramId: pendingHalf.columnId,
                        paramTitulo: pendingHalf.titulo,
                        paramTipo: pendingHalf.tipo,
                    },
                },
            ],
        });
        pendingHalf = null;
    };

    for (const p of params) {
        if (FULL_WIDTH_PARAM_TYPES.has(p.tipo)) {
            flushHalf();
            rows.push({
                id: makeLayoutId('row'),
                showBorder: false,
                columns: [
                    {
                        id: makeLayoutId('col'),
                        width: 12,
                        showBorder: false,
                        content: {
                            kind: 'param',
                            paramId: p.columnId,
                            paramTitulo: p.titulo,
                            paramTipo: p.tipo,
                        },
                    },
                ],
            });
            continue;
        }

        if (!pendingHalf) {
            pendingHalf = p;
        } else {
            rows.push({
                id: makeLayoutId('row'),
                showBorder: false,
                columns: [
                    {
                        id: makeLayoutId('col'),
                        width: 6,
                        showBorder: false,
                        content: {
                            kind: 'param',
                            paramId: pendingHalf.columnId,
                            paramTitulo: pendingHalf.titulo,
                            paramTipo: pendingHalf.tipo,
                        },
                    },
                    {
                        id: makeLayoutId('col'),
                        width: 6,
                        showBorder: false,
                        content: {
                            kind: 'param',
                            paramId: p.columnId,
                            paramTitulo: p.titulo,
                            paramTipo: p.tipo,
                        },
                    },
                ],
            });
            pendingHalf = null;
        }
    }

    flushHalf();
    return rows;
}

/**
 * Genera el FormLayout oficial de grilla de 12 columnas que espera Front_360.
 */
export function buildFormLayout(
    parametros: IParametroPayload[],
    secciones?: LayoutSectionSpec[]
): FormLayout {
    if (!secciones || secciones.length === 0) {
        return {
            sections: [
                {
                    id: makeLayoutId('sec'),
                    title: 'Información General',
                    showTitle: true,
                    showBorder: true,
                    rows: layoutRowsForParams(parametros),
                },
            ],
        };
    }

    const byKey = new Map<string, IParametroPayload>();
    for (const p of parametros) {
        byKey.set(p.columnId, p);
        byKey.set(p.titulo.toLowerCase().trim(), p);
    }

    const placedIds = new Set<string>();
    const sections: FormLayoutSection[] = [];

    for (const sec of secciones) {
        const secParams: IParametroPayload[] = [];
        for (const ref of sec.fields) {
            const found = byKey.get(ref) ?? byKey.get(String(ref).toLowerCase().trim());
            if (found && !placedIds.has(found.columnId)) {
                placedIds.add(found.columnId);
                secParams.push(found);
            }
        }
        if (secParams.length > 0) {
            sections.push({
                id: makeLayoutId('sec'),
                title: sec.title,
                showTitle: sec.showTitle ?? true,
                showBorder: sec.showBorder ?? true,
                rows: layoutRowsForParams(secParams),
            });
        }
    }

    const remaining = parametros.filter((p) => !placedIds.has(p.columnId));
    if (remaining.length > 0) {
        sections.push({
            id: makeLayoutId('sec'),
            title: sections.length === 0 ? 'Información General' : 'Otros Campos',
            showTitle: true,
            showBorder: true,
            rows: layoutRowsForParams(remaining),
        });
    }

    return { sections };
}

function normalizeStatesInput(
    moduleStates?: Array<string | ModuleStateInput>
): Array<{ name: string; color: string }> | undefined {
    if (!moduleStates || moduleStates.length === 0) return undefined;
    return moduleStates
        .map((s) =>
            typeof s === 'string'
                ? { name: s.trim(), color: '#3b82f6' }
                : { name: String(s.name ?? '').trim(), color: s.color || '#3b82f6' }
        )
        .filter((s) => Boolean(s.name));
}

function normalizeUniqueIndexes(
    uniqueIndexes: UniqueIndexInput[] | undefined,
    parametros: IParametroPayload[]
): Array<{ id: string; name: string; columns: string[]; status: boolean }> | undefined {
    if (!uniqueIndexes || uniqueIndexes.length === 0) return undefined;
    const byRef = new Map<string, string>();
    for (const p of parametros) {
        byRef.set(p.columnId, p.columnId);
        byRef.set(p.titulo.toLowerCase().trim(), p.columnId);
    }

    return uniqueIndexes.map((idx, i) => {
        const resolvedCols = idx.columns.map((ref) => {
            const found = byRef.get(ref) ?? byRef.get(String(ref).toLowerCase().trim());
            if (!found) {
                throw new Error(
                    `El índice único "${idx.name || i + 1}" referencia la columna desconocida "${ref}".`
                );
            }
            return found;
        });
        return {
            id: makeLayoutId('idx'),
            name: idx.name?.trim() || `Índice Único ${i + 1}`,
            columns: resolvedCols,
            status: idx.status ?? true,
        };
    });
}

function normalizeTransitionsInput(transitions?: StateTransitionInput[]) {
    if (!transitions || transitions.length === 0) return undefined;
    return transitions.map((t) => ({
        id: t.id || makeLayoutId('tr'),
        fromState: t.fromState,
        toState: t.toState,
        roles: t.roles ?? [],
        visibility: t.visibility ?? ['No gestionados', 'Gestionado'],
        ...(t.color ? { color: t.color } : {}),
        ...(t.executionMethod ? { executionMethod: t.executionMethod } : {}),
        protocolsConfig: t.protocolsConfig ?? {},
        ...(t.conditions ? { conditions: t.conditions } : {}),
        ...(t.conditionsOperator ? { conditionsOperator: t.conditionsOperator } : {}),
    }));
}

export function buildCreateFunctionalityPayload(
    spec: CreateFunctionalitySpec,
    project: ProjectRef,
    segment: SegmentRef
): Record<string, unknown> {
    const rawName = String(spec.name ?? '').trim();
    if (rawName.length < 2) {
        throw new Error('El nombre de la funcionalidad debe tener al menos 2 caracteres.');
    }
    const description = String(spec.description ?? '').trim();
    if (description.length < 5) {
        throw new Error('La descripción de la funcionalidad debe tener al menos 5 caracteres.');
    }

    const moduleType = spec.moduleType ?? 1;
    if (!Number.isInteger(moduleType) || moduleType < 1 || moduleType > 6) {
        throw new Error(`moduleType inválido "${moduleType}". Valores válidos: 1..6.`);
    }

    const upperName = rawName.toUpperCase();
    const location = `${String(project.name).toLowerCase()}/${String(segment.name).toLowerCase()}/${rawName.toLowerCase()}`;
    const structureLocation = `${project.id}/${segment.id}/${rawName}`;

    const parametros = buildParametros(spec.inputs);
    const layout = buildFormLayout(parametros, spec.secciones);
    const normalizedStates = normalizeStatesInput(spec.moduleStates);
    const normalizedTransitions = normalizeTransitionsInput(spec.stateTransitions);
    const normalizedUniqueIndexes = normalizeUniqueIndexes(spec.uniqueIndexes, parametros);

    const hasWorkflow = moduleType === 2 || Boolean(normalizedStates && normalizedStates.length > 0);
    const orderAndVisible = [
        ...parametros.map((p) => p.columnId),
        ...(hasWorkflow ? ['_workflow_status'] : []),
        '_insert_date',
    ];
    const orderAndVisibleApp = parametros.map((p) => p.columnId);

    return {
        name: upperName,
        description,
        location,
        structureLocation,
        moduleType,
        available: spec.available ?? 'Web',
        icon: spec.icon ?? 'mdi:clipboard-text-outline',
        discriminatedLocation: spec.discriminatedLocation ?? false,
        inheritParentLocation: spec.inheritParentLocation ?? true,
        onlyForm: spec.onlyForm ?? false,
        hideFromMenu: spec.hideFromMenu ?? false,
        assignUser: spec.assignUser ?? false,
        entryAndExitValidation: spec.entryAndExitValidation ?? false,
        autoUpdateDependentRecords: spec.autoUpdateDependentRecords ?? false,
        versionControl: spec.versionControl ?? false,
        autoSyncEtl: false,
        etlConfig: {
            enabled: false,
            tableName: '',
            columns: [],
        },
        ...(spec.requireFaceIdValidation !== undefined
            ? { requireFaceIdValidation: spec.requireFaceIdValidation }
            : {}),
        ...(spec.requireTagValidation !== undefined
            ? { requireTagValidation: spec.requireTagValidation }
            : {}),
        ...(spec.selectedModuleP ? { selectedModuleP: spec.selectedModuleP } : {}),
        ...(spec.selectedModuleC ? { selectedModuleC: spec.selectedModuleC } : {}),
        authorizedRoles: [],
        authorizedModules: '',
        link: '',
        parametros,
        orderAndVisible,
        orderAndVisibleApp,
        layout,
        systemColumns: {
            insertDate: {
                label: 'Fecha de creación',
                mode: 'date-time',
                format: 'dd/mm/yyyy hh:mm',
            },
        },
        ...(normalizedStates ? { moduleStates: normalizedStates } : {}),
        ...(normalizedTransitions ? { stateTransitions: normalizedTransitions } : {}),
        ...(normalizedUniqueIndexes ? { uniqueIndexes: normalizedUniqueIndexes } : {}),
        ...(spec.selectRoles ? { selectRoles: spec.selectRoles } : {}),
    };
}

export interface MergeUpdateResult {
    payload: Record<string, unknown>;
    diffSummary: {
        addedFields: Array<{ columnId: string; titulo: string; tipo: string }>;
        updatedFields: Array<{ columnId: string; titulo: string; tipo: string }>;
        removedFields: Array<{ columnId: string; titulo: string }>;
        warnings: string[];
    };
}

const STRIP_RESPONSE_KEYS = new Set([
    '_id',
    '__v',
    '_insert_date',
    '_insert_user_id',
    '_update_date',
    '_update_user_id',
    '_status',
    'label',
    'value',
    'mapDrawerLayout',
]);

export function mergeUpdateFunctionalityPayload(
    existing: Record<string, any>,
    patch: UpdateFunctionalityPatch,
    associatedRecordsCount: number
): MergeUpdateResult {
    const cloned: Record<string, any> = structuredClone(existing);
    for (const key of STRIP_RESPONSE_KEYS) {
        delete cloned[key];
    }

    const warnings: string[] = [];
    const addedFields: Array<{ columnId: string; titulo: string; tipo: string }> = [];
    const updatedFields: Array<{ columnId: string; titulo: string; tipo: string }> = [];
    const removedFields: Array<{ columnId: string; titulo: string }> = [];

    if (patch.name !== undefined) {
        const raw = patch.name.trim();
        if (raw.length < 2) {
            throw new Error('El nombre de la funcionalidad debe tener al menos 2 caracteres.');
        }
        cloned.name = raw.toUpperCase();
        if (typeof cloned.location === 'string' && cloned.location.includes('/')) {
            const parts = cloned.location.split('/');
            parts[parts.length - 1] = raw.toLowerCase();
            cloned.location = parts.join('/');
        }
    }
    if (patch.description !== undefined) cloned.description = patch.description.trim();
    if (patch.icon !== undefined) cloned.icon = patch.icon;
    if (patch.available !== undefined) cloned.available = patch.available;
    if (patch.discriminatedLocation !== undefined) {
        cloned.discriminatedLocation = patch.discriminatedLocation;
    }
    if (patch.inheritParentLocation !== undefined) {
        cloned.inheritParentLocation = patch.inheritParentLocation;
    }
    if (patch.onlyForm !== undefined) cloned.onlyForm = patch.onlyForm;
    if (patch.hideFromMenu !== undefined) cloned.hideFromMenu = patch.hideFromMenu;
    if (patch.assignUser !== undefined) cloned.assignUser = patch.assignUser;
    if (patch.selectRoles !== undefined) cloned.selectRoles = patch.selectRoles;

    if (patch.moduleStates !== undefined) {
        cloned.moduleStates = normalizeStatesInput(patch.moduleStates) ?? [];
    }
    if (patch.stateTransitions !== undefined) {
        cloned.stateTransitions = normalizeTransitionsInput(patch.stateTransitions) ?? [];
    }

    let currentParams: IParametroPayload[] = Array.isArray(cloned.parametros)
        ? structuredClone(cloned.parametros)
        : [];
    const existingIds = new Set<string>(
        currentParams.map((p) => String(p.columnId ?? '')).filter(Boolean)
    );

    // 1. Eliminar campos si se solicitó
    const removedIds = new Set<string>();
    if (patch.eliminarCampos && patch.eliminarCampos.length > 0) {
        if (associatedRecordsCount > 0 && !patch.forzarCambiosConDatos) {
            throw new Error(
                `El módulo tiene ${associatedRecordsCount} registros asociados. Eliminar campos puede dejar datos huérfanos. Confirma con el usuario y pasa "forzarCambiosConDatos: true" si deseas continuar.`
            );
        }

        for (const ref of patch.eliminarCampos) {
            const norm = ref.trim().toLowerCase();
            const idx = currentParams.findIndex(
                (p) =>
                    p.columnId === ref ||
                    String(p.titulo ?? '').trim().toLowerCase() === norm
            );
            if (idx === -1) {
                warnings.push(`No se encontró el campo a eliminar: "${ref}".`);
                continue;
            }
            const [removed] = currentParams.splice(idx, 1);
            removedIds.add(removed.columnId);
            removedFields.push({ columnId: removed.columnId, titulo: removed.titulo });
        }
    }

    // 2. Actualizar campos existentes preservando SIEMPRE su columnId
    if (patch.actualizarCampos && patch.actualizarCampos.length > 0) {
        for (const upd of patch.actualizarCampos) {
            const lookup = upd.columnId || upd.target || upd.titulo || '';
            const norm = lookup.trim().toLowerCase();
            const idx = currentParams.findIndex(
                (p) =>
                    p.columnId === lookup ||
                    String(p.titulo ?? '').trim().toLowerCase() === norm
            );
            if (idx === -1) {
                throw new Error(
                    `No se encontró el campo existente a actualizar: "${lookup}".`
                );
            }

            const prev = currentParams[idx];
            const nextTipoRaw = upd.tipo ?? prev.tipo;
            const normalizedNextTipo = normalizeParamType(nextTipoRaw);

            if (normalizedNextTipo !== prev.tipo && associatedRecordsCount > 0) {
                if (!patch.forzarCambiosConDatos) {
                    throw new Error(
                        `Cambiar el tipo del campo "${prev.titulo}" (${prev.tipo} -> ${normalizedNextTipo}) cuando existen ${associatedRecordsCount} registros asociados requiere "forzarCambiosConDatos: true".`
                    );
                }
                warnings.push(
                    `Se cambió el tipo de "${prev.titulo}" de "${prev.tipo}" a "${normalizedNextTipo}" con ${associatedRecordsCount} registros existentes.`
                );
            }

            // Construimos sobre una copia preservando el columnId original
            const mergedSpec: FieldInputSpec = {
                ...(prev as any),
                ...upd,
                columnId: prev.columnId,
                titulo: upd.titulo ?? prev.titulo,
                tipo: normalizedNextTipo,
            };

            const idsWithoutSelf = new Set(existingIds);
            idsWithoutSelf.delete(prev.columnId);
            const validated = validateAndFormatSingleParam(mergedSpec, idsWithoutSelf);
            validated.columnId = prev.columnId;
            existingIds.add(prev.columnId);

            // Verificar que el nuevo título no colisione con otro campo
            const dupTitle = currentParams.some(
                (other, otherIdx) =>
                    otherIdx !== idx &&
                    String(other.titulo ?? '').trim().toLowerCase() ===
                        validated.titulo.toLowerCase()
            );
            if (dupTitle) {
                throw new Error(
                    `No se puede renombrar "${prev.titulo}" a "${validated.titulo}" porque ya existe otro campo con ese título.`
                );
            }

            currentParams[idx] = validated;
            updatedFields.push({
                columnId: validated.columnId,
                titulo: validated.titulo,
                tipo: validated.tipo,
            });
        }
    }

    // 3. Agregar nuevos campos
    let newlyAddedParams: IParametroPayload[] = [];
    if (patch.agregarCampos && patch.agregarCampos.length > 0) {
        newlyAddedParams = buildParametros(patch.agregarCampos, currentParams);
        currentParams = [...currentParams, ...newlyAddedParams];
        for (const added of newlyAddedParams) {
            addedFields.push({
                columnId: added.columnId,
                titulo: added.titulo,
                tipo: added.tipo,
            });
        }
    }

    cloned.parametros = currentParams;

    // 4. Sincronizar orderAndVisible y orderAndVisibleApp
    const prevOrder = Array.isArray(cloned.orderAndVisible) ? [...cloned.orderAndVisible] : [];
    const filteredOrder = prevOrder.filter((id: string) => !removedIds.has(id));
    for (const added of newlyAddedParams) {
        if (!filteredOrder.includes(added.columnId)) {
            filteredOrder.push(added.columnId);
        }
    }
    cloned.orderAndVisible =
        filteredOrder.length > 0 ? filteredOrder : currentParams.map((p) => p.columnId);

    const prevAppOrder = Array.isArray(cloned.orderAndVisibleApp)
        ? [...cloned.orderAndVisibleApp]
        : [];
    const filteredAppOrder = prevAppOrder.filter((id: string) => !removedIds.has(id));
    for (const added of newlyAddedParams) {
        if (!filteredAppOrder.includes(added.columnId)) {
            filteredAppOrder.push(added.columnId);
        }
    }
    cloned.orderAndVisibleApp =
        filteredAppOrder.length > 0 ? filteredAppOrder : currentParams.map((p) => p.columnId);

    // 5. Sincronizar FormLayout sin destruir el existente salvo que se pida regenerarLayout
    if (patch.regenerarLayout || patch.secciones) {
        cloned.layout = buildFormLayout(currentParams, patch.secciones);
    } else if (cloned.layout && Array.isArray(cloned.layout.sections) && cloned.layout.sections.length > 0) {
        const paramMap = new Map(currentParams.map((p) => [p.columnId, p]));
        for (const section of cloned.layout.sections as FormLayoutSection[]) {
            if (!Array.isArray(section.rows)) continue;
            section.rows = section.rows
                .map((row) => ({
                    ...row,
                    columns: (row.columns ?? [])
                        .filter((col) => {
                            if (col?.content?.kind !== 'param') return true;
                            return !removedIds.has(col.content.paramId);
                        })
                        .map((col) => {
                            if (col?.content?.kind === 'param') {
                                const latest = paramMap.get(col.content.paramId);
                                if (latest) {
                                    return {
                                        ...col,
                                        content: {
                                            ...col.content,
                                            paramTitulo: latest.titulo,
                                            paramTipo: latest.tipo,
                                        },
                                    };
                                }
                            }
                            return col;
                        }),
                }))
                .filter((row) => row.columns.length > 0);
        }

        if (newlyAddedParams.length > 0) {
            const lastSection = cloned.layout.sections[cloned.layout.sections.length - 1];
            lastSection.rows.push(...layoutRowsForParams(newlyAddedParams));
        }
    } else {
        cloned.layout = buildFormLayout(currentParams);
    }

    if (patch.uniqueIndexes !== undefined) {
        cloned.uniqueIndexes = normalizeUniqueIndexes(patch.uniqueIndexes, currentParams) ?? [];
    }

    // Asegurar campos requeridos por CreateFuncDto en PUT /functionalities/admin/:id
    if (!cloned.systemColumns) {
        cloned.systemColumns = {
            insertDate: {
                label: 'Fecha de creación',
                mode: 'date-time',
                format: 'dd/mm/yyyy hh:mm',
            },
        };
    }

    return {
        payload: cloned,
        diffSummary: {
            addedFields,
            updatedFields,
            removedFields,
            warnings,
        },
    };
}

export const FUNCTIONALITY_BUILDER_SPEC = {
    moduleTypes: MODULE_TYPE_NAMES,
    availableChannels: ['Web', 'Móvil', 'Web y Móvil'],
    locationFormat: {
        location: '<project.name.toLowerCase()>/<segment.name.toLowerCase()>/<name.toLowerCase()>',
        structureLocationCreate: '<projectId>/<segmentId>/<name>',
        structureLocationPersisted: '<projectId>/<segmentId>/<functionality_objectId>',
        mongoCollectionName: '<functionality_objectId>',
    },
    validParamTypes: [...VALID_PARAM_TYPES],
    typeAliases: PARAM_TYPE_ALIASES,
    fieldRulesByType: {
        'desplegable-personalizado': 'Requiere opciones: [{ value, label }] (mínimo 1).',
        'desplegable-automatico':
            'Requiere selectedModule (_id del módulo destino) y opcional viewConfig.labelKey (columnId a mostrar).',
        JOIN: 'Requiere JOINField (título de un campo desplegable-automatico del mismo módulo) y JOINValue (columnId del módulo destino).',
        file: `accept opcional dentro de [${VALID_FILE_EXTENSIONS.join(', ')}] (default png, jpg, pdf); maxLength entero "1".."10" (default "3").`,
        users: `usersType dentro de [${VALID_USERS_TYPES.join(', ')}] (default "list").`,
        'date | time | date-time':
            'dateFormat defaults: date="dd/mm/yyyy", time="hh:mm", date-time="dd/mm/yyyy hh:mm".',
        number: `Soporta isCurrency + currencyType [${VALID_CURRENCY_TYPES.join(', ')}], wholeRounding y autoincremental.`,
        checkbox: `Soporta chackboxAutomatic (con firstValue "true"|"false") y requireType [${VALID_REQUIRE_TYPES.join(', ')}].`,
        ubication: 'Soporta markerColor (hex #RRGGBB, default "#000000") y geofence boolean.',
        formula: 'Requiere valueFormula (expresión de cálculo).',
        Rol: 'Selector de roles de cliente.',
    },
    formLayoutSpec: {
        gridColumns: 12,
        fullWidthTypes: [...FULL_WIDTH_PARAM_TYPES],
        structure: {
            sections: [
                {
                    id: 'sec_<id>',
                    title: 'Información General',
                    showTitle: true,
                    showBorder: true,
                    rows: [
                        {
                            id: 'row_<id>',
                            showBorder: false,
                            columns: [
                                {
                                    id: 'col_<id>',
                                    width: 6,
                                    showBorder: false,
                                    content: {
                                        kind: 'param',
                                        paramId: '<columnId>',
                                        paramTitulo: '<titulo>',
                                        paramTipo: '<tipo>',
                                    },
                                },
                            ],
                        },
                    ],
                },
            ],
        },
    },
    systemColumns: {
        reservedIds: [...SYSTEM_COLUMN_IDS],
        defaultInsertDate: {
            label: 'Fecha de creación',
            mode: 'date-time',
            format: 'dd/mm/yyyy hh:mm',
        },
    },
    menuPublicationFlow: [
        '1. Crear módulo con oberon_functionalities_create (retorna _id y moduleId SQL).',
        '2. Habilitar módulo en cliente con oberon_clients_assign_module({ clientId, moduleId }) -> retorna moduleProjectClientId.',
        '3. Consultar permisos disponibles con oberon_permissions_list.',
        '4. Asignar módulo y permisos al rol con oberon_roles_assign_module({ moduleProjectClientId, roleId, permissionsByRol }).',
    ],
};
