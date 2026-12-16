import type { OberonClient } from '../http/oberonClient.js';

interface ParamRelation {
    fieldTitle: string;
    fieldId: string;
    tipo: string;
    targetModuleId: string;
    targetModuleName?: string;
}

interface ModuleNode {
    _id: string;
    id?: string;
    name: string;
    label?: string;
    description?: string;
    moduleType?: number;
    segment?: string;
    fieldsCount: number;
    outgoingRelations: ParamRelation[];
}

const RELATION_TYPES = new Set([
    'desplegable-automatico',
    'join',
    'module',
    'referencia',
    'users',
]);

/**
 * Compone el contexto arquitectónico y grafo de dependencias de un proyecto de Oberon 360
 * consultando exclusivamente endpoints reales de Back_360:
 * - GET /core/projects/findAllProject
 * - GET /core/projects/findAllSegments/:projectId
 * - POST /functionalities/admin/findAllFilters
 */
export class ProjectContextService {
    constructor(private readonly client: OberonClient) {}

    async getProjectContext(params: {
        proyecto: string;
        modulo?: string;
        repositoryId?: string;
    }) {
        const projectsResp = await this.client.get('/core/projects/findAllProject', {
            repositoryId: params.repositoryId,
        });
        const projects: any[] = projectsResp?.data ?? [];
        const query = params.proyecto.trim().toLowerCase();

        const matchedProject =
            projects.find((p) =>
                String(p?.name ?? p?.label ?? '')
                    .toLowerCase()
                    .trim() === query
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

        const funcsResp = await this.client.post(
            '/functionalities/admin/findAllFilters',
            { filters: { columns: [{}] }, discriminatedLocation: false },
            {
                params: { take: 200, page: 1, order: 'ASC' },
                repositoryId: params.repositoryId,
            }
        );
        const allFunctionalities: any[] = funcsResp?.data ?? [];
        const byAnyId = new Map<string, any>();
        for (const f of allFunctionalities) {
            if (f?._id) byAnyId.set(String(f._id), f);
            if (f?.id) byAnyId.set(String(f.id), f);
        }

        // Identificar módulos pertenecientes al proyecto a partir de segmentos o coincidencia por nombre/ruta
        const segmentModuleNames = new Set<string>();
        const segmentModuleIds = new Set<string>();
        const moduleSegmentMap = new Map<string, string>();

        for (const seg of segments) {
            const segName = String(seg?.name ?? seg?.label ?? 'General');
            const segModules: any[] =
                seg?.modules ?? seg?.corModules ?? seg?.projectModules ?? [];
            for (const m of segModules) {
                const mId = m?.id ?? m?.moduleId ?? m?._id;
                const mName = m?.name ?? m?.label ?? m?.moduleName;
                if (mId !== undefined && mId !== null) {
                    segmentModuleIds.add(String(mId));
                    moduleSegmentMap.set(String(mId), segName);
                }
                if (mName) {
                    const norm = String(mName).toLowerCase().trim();
                    segmentModuleNames.add(norm);
                    moduleSegmentMap.set(norm, segName);
                }
            }
        }

        const projectFunctionalities = allFunctionalities.filter((f) => {
            const fId = String(f?._id ?? '');
            const fKey = String(f?.id ?? '');
            const fNameNorm = String(f?.name ?? '').toLowerCase().trim();
            const fLabelNorm = String(f?.label ?? '').toLowerCase().trim();
            const fLocationNorm = String(f?.location ?? '').toLowerCase();

            if (segmentModuleIds.has(fId) || segmentModuleIds.has(fKey)) return true;
            if (segmentModuleNames.has(fNameNorm) || segmentModuleNames.has(fLabelNorm)) return true;
            if (
                matchedProject &&
                (String(f?.projectId ?? '') === String(matchedProject.id) ||
                    fNameNorm.includes(query) ||
                    fLocationNorm.includes(query))
            ) {
                return true;
            }
            return !matchedProject && (fNameNorm.includes(query) || fLocationNorm.includes(query));
        });

        const selectedList =
            projectFunctionalities.length > 0 ? projectFunctionalities : [];

        const nodes: ModuleNode[] = [];
        const edges: Array<{ from: string; to: string; label: string; type: string }> = [];

        for (const func of selectedList) {
            const paramsList: any[] = Array.isArray(func?.parametros) ? func.parametros : [];
            const outgoingRelations: ParamRelation[] = [];

            for (const p of paramsList) {
                const targetId = p?.selectedModule || p?.referencia;
                const tipo = String(p?.tipo ?? '');
                if (targetId && (RELATION_TYPES.has(tipo) || p?.selectedModule || p?.referencia)) {
                    const targetFunc = byAnyId.get(String(targetId));
                    const targetName = targetFunc?.label || targetFunc?.name || String(targetId);
                    outgoingRelations.push({
                        fieldTitle: p?.titulo || p?.columnId,
                        fieldId: p?.columnId,
                        tipo,
                        targetModuleId: String(targetId),
                        targetModuleName: targetName,
                    });
                    edges.push({
                        from: func.label || func.name,
                        to: targetName,
                        label: p?.titulo || p?.columnId,
                        type: tipo || 'relation',
                    });
                }
            }

            const segName =
                moduleSegmentMap.get(String(func?._id)) ||
                moduleSegmentMap.get(String(func?.name ?? '').toLowerCase().trim());

            nodes.push({
                _id: String(func._id),
                id: func.id,
                name: func.name,
                label: func.label,
                description: func.description,
                moduleType: func.moduleType,
                segment: segName,
                fieldsCount: paramsList.length,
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
                        String(f?.label ?? '').toLowerCase().includes(modQuery)
                ) ??
                allFunctionalities.find(
                    (f) =>
                        String(f?.name ?? '').toLowerCase().includes(modQuery) ||
                        String(f?.label ?? '').toLowerCase().includes(modQuery)
                );

            if (targetFunc) {
                const targetIds = new Set([String(targetFunc._id), String(targetFunc.id ?? '')]);
                const incoming = edges.filter(
                    (e) =>
                        e.to === (targetFunc.label || targetFunc.name) ||
                        targetIds.has(e.to)
                );
                const nodeInfo = nodes.find((n) => n._id === String(targetFunc._id));

                moduleDeepDive = {
                    _id: targetFunc._id,
                    name: targetFunc.name,
                    label: targetFunc.label,
                    description: targetFunc.description,
                    moduleType: targetFunc.moduleType,
                    fields: (targetFunc.parametros ?? []).map((p: any) => ({
                        columnId: p.columnId,
                        titulo: p.titulo,
                        tipo: p.tipo,
                        obligatorio: Boolean(p.obligatorio),
                        selectedModule: p.selectedModule || p.referencia || undefined,
                    })),
                    outgoingRelations: nodeInfo?.outgoingRelations ?? [],
                    incomingRelations: incoming,
                };
            }
        }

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
            modulesCount: nodes.length,
            modules: nodes,
            edges,
            ...(moduleDeepDive ? { moduleDeepDive } : {}),
        };
    }
}
