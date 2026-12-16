import type { OberonClient } from '../http/oberonClient.js';

interface ParamRelation {
    fieldTitle: string;
    fieldId: string;
    tipo: string;
    targetModuleId: string;
    targetModuleName?: string;
    displayField?: string;
    labelKey?: string;
    joinField?: string;
    joinValue?: string;
}

interface NormalizedState {
    name: string;
    color: string;
}

interface WorkflowTransitionSummary {
    fromState: string;
    toState: string;
    roles: string[];
    executionMethod?: string;
    targetModuleName?: string;
    conditionsCount: number;
    hasProtocols: boolean;
}

interface WorkflowSummary {
    states: NormalizedState[];
    transitions: WorkflowTransitionSummary[];
    protocolsSummary?: {
        defaultProtocolLabel?: string;
        protocolConditionsCount: number;
        allowedStatesToOpenProtocol?: string[];
    };
}

interface AlertRuleSummary {
    name?: string;
    active: boolean;
    triggerAction?: string;
    operationType?: string;
    targetModuleId?: string;
    targetModuleName?: string;
}

interface SanitizedWebhookSummary {
    httpMethod?: string;
    url?: string;
    payloadMode?: string;
    requiresToken: boolean;
}

interface AutomationsSummary {
    alertManagementRules: AlertRuleSummary[];
    channels: {
        whatsappCount: number;
        emailCount: number;
        teamsCount: number;
        webhookCount: number;
    };
    webhooks?: SanitizedWebhookSummary[];
}

interface ModuleNode {
    _id: string;
    id?: string;
    moduleId?: number | string;
    name: string;
    label?: string;
    description?: string;
    moduleType?: number;
    moduleTypeName?: string;
    available?: string;
    location?: string;
    structureLocation?: string;
    segment?: string;
    discriminatedLocation?: boolean;
    hideFromMenu?: boolean;
    autoSyncEtl?: boolean;
    versionControl?: boolean;
    entryAndExitValidation?: boolean;
    requireFaceIdValidation?: boolean;
    requireTagValidation?: boolean;
    parentModule?: { id: string; name?: string };
    childModule?: { id: string; name?: string };
    fieldsCount: number;
    checklistCount: number;
    causesCount: number;
    selectRoles?: string[];
    authorizedRolesCount: number;
    associatedRecords?: number | null;
    workflow?: WorkflowSummary;
    automations?: AutomationsSummary;
    outgoingRelations: ParamRelation[];
}

const MODULE_TYPE_NAMES: Record<number, string> = {
    1: 'Parametrización',
    2: 'Gestión',
    3: 'Autorización',
    4: 'Power BI',
    5: 'Dashboard',
    6: 'Integración',
};

const RELATION_TYPES = new Set([
    'desplegable-automatico',
    'join',
    'module',
    'referencia',
    'users',
]);

const MAX_FUNCTIONALITIES_PAGES = 20;
const FUNCTIONALITIES_PAGE_SIZE = 200;
const ASSOCIATED_RECORDS_CONCURRENCY = 5;

async function mapWithConcurrency<T, R>(
    items: T[],
    concurrency: number,
    mapper: (item: T) => Promise<R>
): Promise<R[]> {
    const results: R[] = new Array(items.length);
    let index = 0;

    async function worker() {
        while (index < items.length) {
            const current = index++;
            results[current] = await mapper(items[current]);
        }
    }

    const workersCount = Math.min(concurrency, Math.max(1, items.length));
    await Promise.all(Array.from({ length: workersCount }, () => worker()));
    return results;
}

function normalizeStates(states: unknown): NormalizedState[] {
    if (!Array.isArray(states)) return [];
    return states
        .map((s) => {
            if (typeof s === 'string') {
                return { name: s, color: '' };
            }
            if (s && typeof s === 'object') {
                const obj = s as Record<string, unknown>;
                return {
                    name: String(obj.name ?? ''),
                    color: String(obj.color ?? ''),
                };
            }
            return null;
        })
        .filter((s): s is NormalizedState => Boolean(s && s.name));
}

function extractWorkflowSummary(func: any): WorkflowSummary | undefined {
    const states = normalizeStates(func?.moduleStates);
    const rawTransitions = Array.isArray(func?.stateTransitions) ? func.stateTransitions : [];
    const protConfig = func?.protocolosConfig;

    if (states.length === 0 && rawTransitions.length === 0 && !protConfig) {
        return undefined;
    }

    const transitions: WorkflowTransitionSummary[] = rawTransitions.map((t: any) => ({
        fromState: String(t?.fromState ?? ''),
        toState: String(t?.toState ?? ''),
        roles: Array.isArray(t?.roles) ? t.roles.map(String) : [],
        ...(t?.executionMethod?.method ? { executionMethod: String(t.executionMethod.method) } : {}),
        ...(t?.executionMethod?.targetModuleName
            ? { targetModuleName: String(t.executionMethod.targetModuleName) }
            : {}),
        conditionsCount: Array.isArray(t?.conditions) ? t.conditions.length : 0,
        hasProtocols: Boolean(
            t?.protocolsConfig?.defaultProtocolId ||
                (Array.isArray(t?.protocolsConfig?.protocolConditions) &&
                    t.protocolsConfig.protocolConditions.length > 0)
        ),
    }));

    const protocolsSummary =
        protConfig && typeof protConfig === 'object'
            ? {
                  ...(protConfig.defaultProtocolLabel
                      ? { defaultProtocolLabel: String(protConfig.defaultProtocolLabel) }
                      : {}),
                  protocolConditionsCount: Array.isArray(protConfig.protocolConditions)
                      ? protConfig.protocolConditions.length
                      : 0,
                  ...(Array.isArray(protConfig.allowedStatesToOpenProtocol)
                      ? { allowedStatesToOpenProtocol: protConfig.allowedStatesToOpenProtocol.map(String) }
                      : {}),
              }
            : undefined;

    return {
        states,
        transitions,
        ...(protocolsSummary ? { protocolsSummary } : {}),
    };
}

function extractAutomationsSummary(
    func: any,
    byAnyId: Map<string, any>
): AutomationsSummary | undefined {
    const adv = func?.advancedConfiguration;
    if (!adv || typeof adv !== 'object') return undefined;

    const rawAlerts: any[] = [];
    if (Array.isArray(adv.alertManagementList)) {
        rawAlerts.push(...adv.alertManagementList);
    }
    if (adv.alertManagement && typeof adv.alertManagement === 'object') {
        rawAlerts.push(adv.alertManagement);
    }

    const alertManagementRules: AlertRuleSummary[] = rawAlerts.map((rule) => {
        const targetId = rule?.valueEmission?.selectModuleId
            ? String(rule.valueEmission.selectModuleId)
            : undefined;
        const resolvedTarget = targetId ? byAnyId.get(targetId) : undefined;
        return {
            ...(rule?.name ? { name: String(rule.name) } : {}),
            active: rule?.active !== false,
            ...(rule?.triggerAction ? { triggerAction: String(rule.triggerAction) } : {}),
            ...(rule?.operationType ? { operationType: String(rule.operationType) } : {}),
            ...(targetId ? { targetModuleId: targetId } : {}),
            ...(rule?.valueEmission?.selectModuleName || resolvedTarget?.name
                ? {
                      targetModuleName: String(
                          rule?.valueEmission?.selectModuleName ?? resolvedTarget?.name
                      ),
                  }
                : {}),
        };
    });

    const whatsappCount = Array.isArray(adv.emitWhatsapp) ? adv.emitWhatsapp.length : 0;
    const emailCount = Array.isArray(adv.emitEmail) ? adv.emitEmail.length : 0;
    const teamsCount = Array.isArray(adv.emitTeams) ? adv.emitTeams.length : 0;
    const rawWebhooks = Array.isArray(adv.webhookConfig) ? adv.webhookConfig : [];
    const webhookCount = rawWebhooks.length;

    if (
        alertManagementRules.length === 0 &&
        whatsappCount === 0 &&
        emailCount === 0 &&
        teamsCount === 0 &&
        webhookCount === 0
    ) {
        return undefined;
    }

    // Nunca exponer tokens, authHeaders ni authBody en la salida
    const webhooks: SanitizedWebhookSummary[] | undefined =
        webhookCount > 0
            ? rawWebhooks.map((w: any) => ({
                  ...(w?.httpMethod ? { httpMethod: String(w.httpMethod) } : {}),
                  ...(w?.url ? { url: String(w.url) } : {}),
                  ...(w?.payloadMode ? { payloadMode: String(w.payloadMode) } : {}),
                  requiresToken: Boolean(w?.requiresToken || w?.dynamicToken?.enabled),
              }))
            : undefined;

    return {
        alertManagementRules,
        channels: {
            whatsappCount,
            emailCount,
            teamsCount,
            webhookCount,
        },
        ...(webhooks ? { webhooks } : {}),
    };
}

/**
 * Compone el contexto arquitectónico y grafo de dependencias de un proyecto de Oberon 360
 * consultando exclusivamente endpoints reales de Back_360:
 * - GET /core/projects/findAllProject
 * - GET /core/projects/findAllSegments/:projectId
 * - POST /functionalities/admin/findAllFilters (paginado completo)
 * - GET /functionalities/admin/:id/associated-records (opcional / deep-dive)
 * - GET /core/roles/findModulesClients (opcional)
 */
export class ProjectContextService {
    constructor(private readonly client: OberonClient) {}

    private async fetchAllFunctionalities(repositoryId?: string): Promise<any[]> {
        const all: any[] = [];
        const seenIds = new Set<string>();

        for (let page = 1; page <= MAX_FUNCTIONALITIES_PAGES; page++) {
            const resp = await this.client.post(
                '/functionalities/admin/findAllFilters',
                { filters: { columns: [{}] }, discriminatedLocation: false },
                {
                    params: { take: FUNCTIONALITIES_PAGE_SIZE, page, order: 'ASC' },
                    repositoryId,
                }
            );
            const items: any[] = Array.isArray(resp?.data) ? resp.data : [];
            let newAdded = 0;
            for (const item of items) {
                const key = String(item?._id ?? item?.id ?? '');
                if (key && seenIds.has(key)) continue;
                if (key) seenIds.add(key);
                all.push(item);
                newAdded++;
            }

            const meta = resp?.meta ?? {};
            const hasNextPage =
                typeof meta.hasNextPage === 'boolean'
                    ? meta.hasNextPage
                    : typeof meta.pageCount === 'number'
                      ? page < meta.pageCount
                      : items.length >= FUNCTIONALITIES_PAGE_SIZE;

            if (!hasNextPage || items.length === 0 || newAdded === 0) {
                break;
            }
        }

        return all;
    }

    private async fetchAssociatedRecordsCount(
        functionalityId: string,
        repositoryId?: string
    ): Promise<number | null> {
        try {
            const resp = await this.client.get(
                `/functionalities/admin/${functionalityId}/associated-records`,
                { repositoryId }
            );
            const raw = resp?.data?.associatedRecords ?? resp?.associatedRecords;
            return typeof raw === 'number' ? raw : null;
        } catch {
            return null;
        }
    }

    private async fetchRolesMatrix(
        projectModuleIds: Set<string>,
        repositoryId?: string
    ): Promise<unknown[] | undefined> {
        try {
            const resp = await this.client.get('/core/roles/findModulesClients', {
                params: { take: 200, page: 1, order: 'ASC' },
                repositoryId,
            });
            const data: any[] = Array.isArray(resp?.data) ? resp.data : [];
            const filtered = data.filter((entry) => {
                const modId = String(entry?.moduleId ?? entry?.module?.id ?? entry?.id ?? '');
                if (projectModuleIds.size > 0 && modId && projectModuleIds.has(modId)) {
                    return true;
                }
                if (Array.isArray(entry?.modules) || Array.isArray(entry?.segments)) {
                    return true;
                }
                return projectModuleIds.size === 0;
            });
            return filtered.length > 0 ? filtered : data.slice(0, 50);
        } catch {
            return undefined;
        }
    }

    async getProjectContext(params: {
        proyecto: string;
        modulo?: string;
        incluirConteoRegistros?: boolean;
        incluirPermisos?: boolean;
        repositoryId?: string;
    }) {
        const projectsResp = await this.client.get('/core/projects/findAllProject', {
            repositoryId: params.repositoryId,
        });
        const projects: any[] = projectsResp?.data ?? [];
        const query = params.proyecto.trim().toLowerCase();

        const matchedProject =
            projects.find(
                (p) =>
                    String(p?.name ?? p?.label ?? '')
                        .toLowerCase()
                        .trim() === query || String(p?.id ?? '') === params.proyecto.trim()
            ) ??
            projects.find((p) =>
                `${p?.name ?? ''} ${p?.label ?? ''} ${p?.description ?? ''}`
                    .toLowerCase()
                    .includes(query)
            );

        let segments: any[] = [];
        if (matchedProject?.id !== undefined && matchedProject?.id !== null) {
            try {
                const segResp = await this.client.get(
                    `/core/projects/findAllSegments/${matchedProject.id}`,
                    { repositoryId: params.repositoryId }
                );
                segments = segResp?.data ?? [];
            } catch {
                segments = [];
            }
        }

        const allFunctionalities = await this.fetchAllFunctionalities(params.repositoryId);
        const byAnyId = new Map<string, any>();
        for (const f of allFunctionalities) {
            if (f?._id) byAnyId.set(String(f._id), f);
            if (f?.id) byAnyId.set(String(f.id), f);
            if (f?.moduleId !== undefined && f?.moduleId !== null) {
                byAnyId.set(String(f.moduleId), f);
            }
        }

        // Identificar módulos pertenecientes al proyecto desde segmentos, structureLocation y moduleId
        const segmentModuleNames = new Set<string>();
        const segmentModuleIds = new Set<string>();
        const moduleSegmentMap = new Map<string, string>();
        const segmentById = new Map<string, string>();

        for (const seg of segments) {
            const segName = String(seg?.name ?? seg?.label ?? 'General');
            if (seg?.id !== undefined && seg?.id !== null) {
                segmentById.set(String(seg.id), segName);
            }
            const segModules: any[] =
                seg?.modules ?? seg?.corModules ?? seg?.projectModules ?? [];
            for (const m of segModules) {
                const candidates = [m?.id, m?.moduleId, m?._id].filter(
                    (v) => v !== undefined && v !== null && String(v) !== ''
                );
                for (const c of candidates) {
                    segmentModuleIds.add(String(c));
                    moduleSegmentMap.set(String(c), segName);
                }
                const mName = m?.name ?? m?.label ?? m?.moduleName;
                if (mName) {
                    const norm = String(mName).toLowerCase().trim();
                    segmentModuleNames.add(norm);
                    moduleSegmentMap.set(norm, segName);
                }
            }
        }

        const matchedProjectIdStr =
            matchedProject?.id !== undefined && matchedProject?.id !== null
                ? String(matchedProject.id)
                : '';

        const projectFunctionalities = allFunctionalities.filter((f) => {
            const fId = String(f?._id ?? '');
            const fKey = String(f?.id ?? '');
            const fSqlModuleId =
                f?.moduleId !== undefined && f?.moduleId !== null ? String(f.moduleId) : '';
            const fNameNorm = String(f?.name ?? '').toLowerCase().trim();
            const fLabelNorm = String(f?.label ?? '').toLowerCase().trim();
            const fLocationNorm = String(f?.location ?? '').toLowerCase();
            const structureParts = String(f?.structureLocation ?? '').split('/');
            const structureProjectId = structureParts[0] || '';

            if (
                matchedProjectIdStr &&
                structureProjectId &&
                structureProjectId === matchedProjectIdStr
            ) {
                return true;
            }
            if (
                segmentModuleIds.has(fId) ||
                segmentModuleIds.has(fKey) ||
                (fSqlModuleId && segmentModuleIds.has(fSqlModuleId))
            ) {
                return true;
            }
            if (segmentModuleNames.has(fNameNorm) || segmentModuleNames.has(fLabelNorm)) {
                return true;
            }
            if (
                matchedProject &&
                (String(f?.projectId ?? '') === matchedProjectIdStr ||
                    fNameNorm.includes(query) ||
                    fLocationNorm.includes(query))
            ) {
                return true;
            }
            return !matchedProject && (fNameNorm.includes(query) || fLocationNorm.includes(query));
        });

        const selectedList = projectFunctionalities.length > 0 ? projectFunctionalities : [];

        // Conteo de registros opcional (concurrencia limitada)
        const associatedRecordsById = new Map<string, number | null>();
        if (params.incluirConteoRegistros) {
            const ids = selectedList.map((f) => String(f._id));
            const counts = await mapWithConcurrency(
                ids,
                ASSOCIATED_RECORDS_CONCURRENCY,
                async (id) => ({
                    id,
                    count: await this.fetchAssociatedRecordsCount(id, params.repositoryId),
                })
            );
            for (const item of counts) {
                associatedRecordsById.set(item.id, item.count);
            }
        }

        const nodes: ModuleNode[] = [];
        const edges: Array<{ from: string; to: string; label: string; type: string }> = [];
        const projectSqlModuleIds = new Set<string>();

        for (const func of selectedList) {
            if (func?.moduleId !== undefined && func?.moduleId !== null) {
                projectSqlModuleIds.add(String(func.moduleId));
            }
            const paramsList: any[] = Array.isArray(func?.parametros) ? func.parametros : [];
            const outgoingRelations: ParamRelation[] = [];

            for (const p of paramsList) {
                const targetId = p?.selectedModule || p?.referencia;
                const tipo = String(p?.tipo ?? '');
                const tipoLower = tipo.toLowerCase();
                if (
                    targetId &&
                    (RELATION_TYPES.has(tipoLower) || p?.selectedModule || p?.referencia)
                ) {
                    const targetFunc = byAnyId.get(String(targetId));
                    const targetName = targetFunc?.label || targetFunc?.name || String(targetId);
                    outgoingRelations.push({
                        fieldTitle: p?.titulo || p?.columnId,
                        fieldId: p?.columnId,
                        tipo,
                        targetModuleId: String(targetId),
                        targetModuleName: targetName,
                        ...(p?.displayField ? { displayField: String(p.displayField) } : {}),
                        ...(p?.viewConfig?.labelKey
                            ? { labelKey: String(p.viewConfig.labelKey) }
                            : {}),
                        ...(p?.JOINField ? { joinField: String(p.JOINField) } : {}),
                        ...(p?.JOINValue ? { joinValue: String(p.JOINValue) } : {}),
                    });
                    edges.push({
                        from: func.label || func.name,
                        to: targetName,
                        label: p?.titulo || p?.columnId,
                        type: tipo || 'relation',
                    });
                }
            }

            const structureParts = String(func?.structureLocation ?? '').split('/');
            const structureSegmentId = structureParts[1] || '';

            const segName =
                (structureSegmentId ? segmentById.get(structureSegmentId) : undefined) ||
                moduleSegmentMap.get(String(func?._id)) ||
                (func?.moduleId !== undefined && func?.moduleId !== null
                    ? moduleSegmentMap.get(String(func.moduleId))
                    : undefined) ||
                moduleSegmentMap.get(String(func?.name ?? '').toLowerCase().trim());

            const parentRef = func?.selectedModuleP
                ? {
                      id: String(func.selectedModuleP),
                      name: byAnyId.get(String(func.selectedModuleP))?.name,
                  }
                : undefined;
            const childRef = func?.selectedModuleC
                ? {
                      id: String(func.selectedModuleC),
                      name: byAnyId.get(String(func.selectedModuleC))?.name,
                  }
                : undefined;

            const workflow = extractWorkflowSummary(func);
            const automations = extractAutomationsSummary(func, byAnyId);
            const assocCount = associatedRecordsById.get(String(func._id));

            nodes.push({
                _id: String(func._id),
                id: func.id,
                ...(func.moduleId !== undefined && func.moduleId !== null
                    ? { moduleId: func.moduleId }
                    : {}),
                name: func.name,
                label: func.label,
                description: func.description,
                moduleType: func.moduleType,
                ...(typeof func.moduleType === 'number' && MODULE_TYPE_NAMES[func.moduleType]
                    ? { moduleTypeName: MODULE_TYPE_NAMES[func.moduleType] }
                    : {}),
                ...(func.available ? { available: String(func.available) } : {}),
                ...(func.location ? { location: String(func.location) } : {}),
                ...(func.structureLocation
                    ? { structureLocation: String(func.structureLocation) }
                    : {}),
                segment: segName,
                ...(typeof func.discriminatedLocation === 'boolean'
                    ? { discriminatedLocation: func.discriminatedLocation }
                    : {}),
                ...(typeof func.hideFromMenu === 'boolean'
                    ? { hideFromMenu: func.hideFromMenu }
                    : {}),
                ...(typeof func.autoSyncEtl === 'boolean'
                    ? { autoSyncEtl: func.autoSyncEtl }
                    : {}),
                ...(typeof func.versionControl === 'boolean'
                    ? { versionControl: func.versionControl }
                    : {}),
                ...(typeof func.entryAndExitValidation === 'boolean'
                    ? { entryAndExitValidation: func.entryAndExitValidation }
                    : {}),
                ...(typeof func.requireFaceIdValidation === 'boolean'
                    ? { requireFaceIdValidation: func.requireFaceIdValidation }
                    : {}),
                ...(typeof func.requireTagValidation === 'boolean'
                    ? { requireTagValidation: func.requireTagValidation }
                    : {}),
                ...(parentRef ? { parentModule: parentRef } : {}),
                ...(childRef ? { childModule: childRef } : {}),
                fieldsCount: paramsList.length,
                checklistCount: Array.isArray(func?.checklist) ? func.checklist.length : 0,
                causesCount: Array.isArray(func?.causes) ? func.causes.length : 0,
                ...(Array.isArray(func?.selectRoles) && func.selectRoles.length > 0
                    ? { selectRoles: func.selectRoles.map(String) }
                    : {}),
                authorizedRolesCount: Array.isArray(func?.authorizedRoles)
                    ? func.authorizedRoles.length
                    : 0,
                ...(assocCount !== undefined ? { associatedRecords: assocCount } : {}),
                ...(workflow ? { workflow } : {}),
                ...(automations ? { automations } : {}),
                outgoingRelations,
            });
        }

        let moduleDeepDive: Record<string, unknown> | undefined;
        if (params.modulo) {
            const modQuery = params.modulo.trim().toLowerCase();
            const targetFunc =
                selectedList.find(
                    (f) =>
                        String(f?.name ?? '').toLowerCase().includes(modQuery) ||
                        String(f?.label ?? '').toLowerCase().includes(modQuery) ||
                        String(f?._id ?? '').toLowerCase() === modQuery
                ) ??
                allFunctionalities.find(
                    (f) =>
                        String(f?.name ?? '').toLowerCase().includes(modQuery) ||
                        String(f?.label ?? '').toLowerCase().includes(modQuery) ||
                        String(f?._id ?? '').toLowerCase() === modQuery
                );

            if (targetFunc) {
                const targetIds = new Set([String(targetFunc._id), String(targetFunc.id ?? '')]);
                const incoming = edges.filter(
                    (e) =>
                        e.to === (targetFunc.label || targetFunc.name) || targetIds.has(e.to)
                );
                const nodeInfo = nodes.find((n) => n._id === String(targetFunc._id));

                let deepAssocCount = associatedRecordsById.get(String(targetFunc._id));
                if (deepAssocCount === undefined) {
                    deepAssocCount = await this.fetchAssociatedRecordsCount(
                        String(targetFunc._id),
                        params.repositoryId
                    );
                }

                moduleDeepDive = {
                    _id: targetFunc._id,
                    ...(targetFunc.moduleId !== undefined ? { moduleId: targetFunc.moduleId } : {}),
                    name: targetFunc.name,
                    label: targetFunc.label,
                    description: targetFunc.description,
                    moduleType: targetFunc.moduleType,
                    ...(typeof targetFunc.moduleType === 'number' &&
                    MODULE_TYPE_NAMES[targetFunc.moduleType]
                        ? { moduleTypeName: MODULE_TYPE_NAMES[targetFunc.moduleType] }
                        : {}),
                    structureLocation: targetFunc.structureLocation,
                    location: targetFunc.location,
                    associatedRecords: deepAssocCount,
                    fields: (targetFunc.parametros ?? []).map((p: any) => ({
                        columnId: p.columnId,
                        titulo: p.titulo,
                        tipo: p.tipo,
                        obligatorio: Boolean(p.obligatorio),
                        selectedModule: p.selectedModule || p.referencia || undefined,
                        ...(p.viewConfig?.labelKey ? { labelKey: p.viewConfig.labelKey } : {}),
                        ...(Array.isArray(p.opciones) && p.opciones.length > 0
                            ? { opciones: p.opciones }
                            : {}),
                    })),
                    workflow: nodeInfo?.workflow ?? extractWorkflowSummary(targetFunc),
                    automations:
                        nodeInfo?.automations ?? extractAutomationsSummary(targetFunc, byAnyId),
                    checklist: Array.isArray(targetFunc.checklist) ? targetFunc.checklist : [],
                    causes: Array.isArray(targetFunc.causes) ? targetFunc.causes : [],
                    uniqueIndexes: Array.isArray(targetFunc.uniqueIndexes)
                        ? targetFunc.uniqueIndexes
                        : [],
                    outgoingRelations: nodeInfo?.outgoingRelations ?? [],
                    incomingRelations: incoming,
                };
            }
        }

        const rolesMatrix = params.incluirPermisos
            ? await this.fetchRolesMatrix(projectSqlModuleIds, params.repositoryId)
            : undefined;

        return {
            proyectoBuscado: params.proyecto,
            project: matchedProject
                ? {
                      id: matchedProject.id,
                      name: matchedProject.name,
                      label: matchedProject.label,
                      description: matchedProject.description,
                  }
                : null,
            availableProjects: !matchedProject
                ? projects.map((p) => ({ id: p.id, name: p.name, label: p.label }))
                : undefined,
            segments: segments.map((s) => ({
                id: s.id,
                name: s.name || s.label,
                description: s.description,
            })),
            totalTenantFunctionalitiesScanned: allFunctionalities.length,
            modulesCount: nodes.length,
            modules: nodes,
            edges,
            ...(rolesMatrix !== undefined ? { rolesMatrix } : {}),
            ...(moduleDeepDive ? { moduleDeepDive } : {}),
        };
    }
}
