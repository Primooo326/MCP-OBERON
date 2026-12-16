import type { OberonClient } from '../http/oberonClient.js';
import type { ExcelExporter } from '../storage/excelExporter.js';
import {
    buildFieldMaps,
    mapRecordColumnsToTitles,
    resolveFieldKey,
    translateFilterKeys,
    translateRecordPayloadKeys,
    type FunctionalityParamDef,
} from './filterTranslator.js';
import {
    buildCreateFunctionalityPayload,
    mergeUpdateFunctionalityPayload,
    normalizeParamType,
    type CreateFunctionalitySpec,
    type FieldInputSpec,
    type UpdateFunctionalityPatch,
} from './functionalityBuilder.js';

export interface PaginationParams {
    cantidad?: number;
    pagina?: number;
    orden?: 'ASC' | 'DESC';
}

export interface SearchRecordsParams extends PaginationParams {
    idFuncionalidad: string;
    filtro?: Record<string, unknown>;
    operador?: 'AND' | 'OR';
    discriminatedLocation?: boolean;
    includeInactive?: boolean;
    exportToExcel?: boolean;
    repositoryId?: string;
}

export interface GroupSummaryParams {
    idFuncionalidad: string;
    groupBy: string;
    filtro?: Record<string, unknown>;
    operador?: 'AND' | 'OR';
    groupTake?: number;
    groupOrder?: 'ASC' | 'DESC';
    maxGroups?: number;
    discriminatedLocation?: boolean;
    includeInactive?: boolean;
    repositoryId?: string;
}

export interface GroupItemsParams extends PaginationParams {
    idFuncionalidad: string;
    groupBy: string;
    groupKey: string;
    groupTerm?: string;
    filtro?: Record<string, unknown>;
    operador?: 'AND' | 'OR';
    discriminatedLocation?: boolean;
    includeInactive?: boolean;
    repositoryId?: string;
}

export interface ExcelExportMeta {
    excelFilename: string;
    excelUrl: string;
    excelExpiresAt: string;
}

export class FunctionalitiesService {
    constructor(
        private readonly client: OberonClient,
        private readonly excelExporter?: ExcelExporter
    ) {}

    async listFunctionalities(params: {
        filtro?: Record<string, unknown>;
        cantidad?: number;
        pagina?: number;
        orden?: 'ASC' | 'DESC';
        exportToExcel?: boolean;
        repositoryId?: string;
    }) {
        const body = {
            filters: { columns: [params.filtro ?? {}] },
            discriminatedLocation: false,
        };
        const pageOptions = {
            take: params.cantidad ?? 10,
            page: params.pagina ?? 1,
            order: params.orden ?? 'DESC',
        };

        const response = await this.client.post('/functionalities/admin/findAllFilters', body, {
            params: pageOptions,
            repositoryId: params.repositoryId,
        });

        const items: Record<string, unknown>[] = response?.data ?? [];
        const meta = response?.meta ?? {};

        let exportMeta: ExcelExportMeta | undefined;
        if (params.exportToExcel && items.length > 0 && this.excelExporter) {
            const uploaded = await this.excelExporter.exportRows(items, 'funcionalidades');
            exportMeta = {
                excelFilename: uploaded.filename,
                excelUrl: uploaded.url,
                excelExpiresAt: uploaded.expiresAt,
            };
        }

        return {
            type: 'list' as const,
            data: items,
            count: items.length,
            meta: { ...meta, ...exportMeta },
        };
    }

    async findFunctionalityByName(nombre: string, repositoryId?: string) {
        const body = {
            filters: { columns: [{ name: { contains: nombre } }] },
            discriminatedLocation: false,
        };

        const response = await this.client.post('/functionalities/admin/findAllFilters', body, {
            params: { take: 1, page: 1 },
            repositoryId,
        });

        const items: unknown[] = response?.data ?? [];
        if (items.length === 0) {
            return {
                type: 'detail' as const,
                data: null,
                meta: { found: false },
            };
        }

        return {
            type: 'detail' as const,
            data: items[0],
            meta: { found: true },
        };
    }

    async getFunctionalityById(id: string, repositoryId?: string) {
        const response = await this.client.get(`/functionalities/admin/${id}`, {
            repositoryId,
        });
        return response?.data ?? null;
    }

    async searchRecords(params: SearchRecordsParams) {
        const funcionalidad = await this.getFunctionalityById(
            params.idFuncionalidad,
            params.repositoryId
        );

        if (!funcionalidad) {
            throw new Error(
                `La definición para la funcionalidad con ID '${params.idFuncionalidad}' no fue encontrada.`
            );
        }

        const parametros: FunctionalityParamDef[] = funcionalidad.parametros ?? [];
        const maps = buildFieldMaps(parametros);
        const translatedFilter = translateFilterKeys(params.filtro ?? {}, maps) as Record<
            string,
            unknown
        >;

        const body = {
            filters: {
                columns: [translatedFilter],
                ...(params.operador ? { operator: params.operador } : {}),
            },
            discriminatedLocation: params.discriminatedLocation ?? false,
            ...(params.includeInactive !== undefined
                ? { includeInactive: params.includeInactive }
                : {}),
        };

        const pageOptions = {
            take: params.cantidad ?? 10,
            page: params.pagina ?? 1,
            order: params.orden ?? 'DESC',
        };

        const response = await this.client.post(
            `/functionalities/register/findAllFilters/${params.idFuncionalidad}`,
            body,
            {
                params: pageOptions,
                repositoryId: params.repositoryId,
            }
        );

        const registros: Record<string, unknown>[] = response?.data ?? [];
        const meta = response?.meta ?? {};

        let exportMeta: ExcelExportMeta | undefined;
        if (params.exportToExcel && registros.length > 0 && this.excelExporter) {
            const mappedRows = registros.map((reg) => mapRecordColumnsToTitles(reg, maps.fieldsMap));
            const uploaded = await this.excelExporter.exportRows(
                mappedRows,
                `${funcionalidad.name || 'funcionalidad'}-registros`
            );
            exportMeta = {
                excelFilename: uploaded.filename,
                excelUrl: uploaded.url,
                excelExpiresAt: uploaded.expiresAt,
            };
        }

        return {
            type: 'list' as const,
            data: registros,
            count: registros.length,
            meta: {
                ...meta,
                funcionalidadName: funcionalidad.name,
                fieldsMap: maps.fieldsMap,
                ...exportMeta,
            },
        };
    }

    async getRecordById(idFuncionalidad: string, itemId: string, repositoryId?: string) {
        const response = await this.client.get(
            `/functionalities/register/${idFuncionalidad}/${itemId}`,
            { repositoryId }
        );
        const record = response?.data ?? null;
        return {
            type: 'detail' as const,
            data: record,
            meta: { found: Boolean(record) },
        };
    }

    async getRecordHierarchy(idFuncionalidad: string, itemId: string, repositoryId?: string) {
        const response = await this.client.get(
            `/functionalities/register/${idFuncionalidad}/${itemId}/hierarchy`,
            { repositoryId }
        );
        const data = response?.data ?? response;
        return {
            type: 'detail' as const,
            data,
            meta: { found: Boolean(data) },
        };
    }

    async groupRecordsSummary(params: GroupSummaryParams) {
        const funcionalidad = await this.getFunctionalityById(
            params.idFuncionalidad,
            params.repositoryId
        );
        const maps = buildFieldMaps(funcionalidad?.parametros ?? []);
        const resolvedGroupBy = resolveFieldKey(params.groupBy, maps);
        const translatedFilter = translateFilterKeys(params.filtro ?? {}, maps) as Record<
            string,
            unknown
        >;

        const body = {
            groupBy: resolvedGroupBy,
            ...(params.groupTake !== undefined ? { groupTake: params.groupTake } : {}),
            ...(params.groupOrder ? { groupOrder: params.groupOrder } : {}),
            ...(params.maxGroups !== undefined ? { maxGroups: params.maxGroups } : {}),
            filters: {
                columns: [translatedFilter],
                ...(params.operador ? { operator: params.operador } : {}),
            },
            discriminatedLocation: params.discriminatedLocation ?? false,
            ...(params.includeInactive !== undefined
                ? { includeInactive: params.includeInactive }
                : {}),
        };

        const response = await this.client.post(
            `/functionalities/register/findGrouped/${params.idFuncionalidad}`,
            body,
            { repositoryId: params.repositoryId }
        );

        const data = response?.data ?? [];
        return {
            type: 'list' as const,
            data,
            count: Array.isArray(data) ? data.length : 0,
            meta: {
                ...(response?.meta ?? {}),
                groupByColumnId: resolvedGroupBy,
                funcionalidadName: funcionalidad?.name,
                fieldsMap: maps.fieldsMap,
            },
        };
    }

    async groupRecordsItems(params: GroupItemsParams) {
        const funcionalidad = await this.getFunctionalityById(
            params.idFuncionalidad,
            params.repositoryId
        );
        const maps = buildFieldMaps(funcionalidad?.parametros ?? []);
        const resolvedGroupBy = resolveFieldKey(params.groupBy, maps);
        const translatedFilter = translateFilterKeys(params.filtro ?? {}, maps) as Record<
            string,
            unknown
        >;

        const body = {
            groupBy: resolvedGroupBy,
            groupKey: params.groupKey,
            ...(params.groupTerm ? { groupTerm: params.groupTerm } : {}),
            filters: {
                columns: [translatedFilter],
                ...(params.operador ? { operator: params.operador } : {}),
            },
            discriminatedLocation: params.discriminatedLocation ?? false,
            ...(params.includeInactive !== undefined
                ? { includeInactive: params.includeInactive }
                : {}),
        };

        const response = await this.client.post(
            `/functionalities/register/findGroupRecords/${params.idFuncionalidad}`,
            body,
            {
                params: {
                    take: params.cantidad ?? 10,
                    page: params.pagina ?? 1,
                    order: params.orden ?? 'DESC',
                },
                repositoryId: params.repositoryId,
            }
        );

        const data = response?.data ?? [];
        return {
            type: 'list' as const,
            data,
            count: Array.isArray(data) ? data.length : 0,
            meta: {
                ...(response?.meta ?? {}),
                groupByColumnId: resolvedGroupBy,
                groupKey: params.groupKey,
                funcionalidadName: funcionalidad?.name,
                fieldsMap: maps.fieldsMap,
            },
        };
    }

    async createRecord(
        idFuncionalidad: string,
        datos: Record<string, unknown>,
        repositoryId?: string
    ) {
        const funcionalidad = await this.getFunctionalityById(idFuncionalidad, repositoryId);
        const maps = buildFieldMaps(funcionalidad?.parametros ?? []);
        const body = translateRecordPayloadKeys(datos, maps);

        const response = await this.client.post(`/functionalities/register/${idFuncionalidad}`, body, {
            repositoryId,
        });

        return {
            type: 'create' as const,
            success: true,
            data: response?.data ?? response,
            message: 'Registro creado exitosamente.',
        };
    }

    async updateRecord(
        idFuncionalidad: string,
        itemId: string,
        datos: Record<string, unknown>,
        repositoryId?: string
    ) {
        const funcionalidad = await this.getFunctionalityById(idFuncionalidad, repositoryId);
        const maps = buildFieldMaps(funcionalidad?.parametros ?? []);
        const body = translateRecordPayloadKeys(datos, maps);

        const response = await this.client.put(
            `/functionalities/register/${idFuncionalidad}/${itemId}`,
            body,
            { repositoryId }
        );

        return {
            type: 'update' as const,
            success: true,
            data: response?.data ?? response,
            message: 'Registro actualizado exitosamente.',
        };
    }

    async getModuleUsers(idFuncionalidad: string, field: string, repositoryId?: string) {
        const funcionalidad = await this.getFunctionalityById(idFuncionalidad, repositoryId);
        const maps = buildFieldMaps(funcionalidad?.parametros ?? []);
        const resolvedField = resolveFieldKey(field, maps);

        const response = await this.client.get(
            `/functionalities/register/module-users/${idFuncionalidad}`,
            {
                params: { field: resolvedField },
                repositoryId,
            }
        );

        const data = response?.data ?? [];
        return {
            type: 'list' as const,
            data,
            count: Array.isArray(data) ? data.length : 0,
            meta: { fieldColumnId: resolvedField },
        };
    }

    async getAllowedLocations(repositoryId?: string) {
        const response = await this.client.get('/functionalities/register/findAllowedLocations', {
            repositoryId,
        });
        const data = response?.data ?? [];
        return {
            type: 'list' as const,
            data,
            count: Array.isArray(data) ? data.length : 0,
            meta: {},
        };
    }

    async getAssociatedRecords(idFuncionalidad: string, repositoryId?: string) {
        const response = await this.client.get(
            `/functionalities/admin/${idFuncionalidad}/associated-records`,
            { repositoryId }
        );
        const data = response?.data ?? response ?? null;
        return {
            type: 'detail' as const,
            data,
            meta: { idFuncionalidad, found: Boolean(data) },
        };
    }

    async generateDescription(params: {
        target: 'module' | 'column' | 'project';
        details: Record<string, unknown>;
        currentDescription?: string;
        repositoryId?: string;
    }) {
        const response = await this.client.post(
            '/functionalities/admin/ai/generate-description',
            {
                target: params.target,
                details: params.details,
                ...(params.currentDescription
                    ? { currentDescription: params.currentDescription }
                    : {}),
            },
            { repositoryId: params.repositoryId }
        );
        const data = response?.data ?? response ?? null;
        return {
            type: 'detail' as const,
            data,
            meta: { target: params.target, found: Boolean(data) },
        };
    }

    private async enrichRelationInputs(
        inputs: FieldInputSpec[] | undefined,
        repositoryId?: string
    ): Promise<void> {
        if (!inputs || inputs.length === 0) return;

        for (const field of inputs) {
            const normalizedTipo = normalizeParamType(field.tipo);
            if (normalizedTipo !== 'desplegable-automatico') continue;

            const targetId = String(field.selectedModule ?? '').trim();
            if (!targetId) {
                throw new Error(
                    `El campo "${field.titulo}" (desplegable-automatico) requiere "selectedModule".`
                );
            }

            const targetFunc = await this.getFunctionalityById(targetId, repositoryId);
            if (!targetFunc) {
                throw new Error(
                    `El módulo destino "${targetId}" referenciado por "${field.titulo}" no existe en Oberon 360.`
                );
            }

            if (!field.viewConfig?.labelKey) {
                const targetParams: Array<Record<string, any>> = Array.isArray(targetFunc.parametros)
                    ? targetFunc.parametros
                    : [];
                const preferred =
                    targetParams.find((p) => p?.tipo === 'text' || p?.tipo === 'number') ??
                    targetParams[0];
                if (preferred?.columnId) {
                    field.viewConfig = {
                        tableKeys: field.viewConfig?.tableKeys ?? [String(preferred.columnId)],
                        labelKey: String(preferred.columnId),
                        cardConfig: field.viewConfig?.cardConfig ?? '',
                    };
                }
            }
        }
    }

    private async resolveProjectAndSegment(params: {
        proyecto?: string;
        projectId?: string | number;
        segmento?: string;
        segmentId?: string | number;
        repositoryId?: string;
    }) {
        const projectsResp = await this.client.get('/core/projects/findAllProject', {
            repositoryId: params.repositoryId,
        });
        const projects: any[] = Array.isArray(projectsResp?.data) ? projectsResp.data : [];

        const pIdQuery = params.projectId !== undefined ? String(params.projectId).trim() : '';
        const pNameQuery = params.proyecto ? params.proyecto.trim().toLowerCase() : '';

        const matchedProject =
            (pIdQuery
                ? projects.find((p) => String(p?.id ?? '') === pIdQuery)
                : undefined) ??
            (pNameQuery
                ? projects.find(
                      (p) =>
                          String(p?.name ?? p?.label ?? '')
                              .trim()
                              .toLowerCase() === pNameQuery
                  ) ??
                  projects.find((p) =>
                      `${p?.name ?? ''} ${p?.label ?? ''}`.toLowerCase().includes(pNameQuery)
                  )
                : undefined);

        if (!matchedProject) {
            const avail = projects
                .slice(0, 15)
                .map((p) => `${p.id}: ${p.name || p.label}`)
                .join(', ');
            throw new Error(
                `No se encontró el proyecto solicitado (projectId="${pIdQuery}", proyecto="${params.proyecto ?? ''}"). Proyectos disponibles: [${avail}]`
            );
        }

        const segResp = await this.client.get(
            `/core/projects/findAllSegments/${matchedProject.id}`,
            { repositoryId: params.repositoryId }
        );
        const segments: any[] = Array.isArray(segResp?.data) ? segResp.data : [];

        const sIdQuery = params.segmentId !== undefined ? String(params.segmentId).trim() : '';
        const sNameQuery = params.segmento ? params.segmento.trim().toLowerCase() : '';

        const matchedSegment =
            (sIdQuery
                ? segments.find((s) => String(s?.id ?? '') === sIdQuery)
                : undefined) ??
            (sNameQuery
                ? segments.find(
                      (s) =>
                          String(s?.name ?? s?.label ?? '')
                              .trim()
                              .toLowerCase() === sNameQuery
                  ) ??
                  segments.find((s) =>
                      `${s?.name ?? ''} ${s?.label ?? ''}`.toLowerCase().includes(sNameQuery)
                  )
                : undefined);

        if (!matchedSegment) {
            const availSegs = segments
                .slice(0, 15)
                .map((s) => `${s.id}: ${s.name || s.label}`)
                .join(', ');
            throw new Error(
                `No se encontró el segmento en el proyecto "${matchedProject.name}" (segmentId="${sIdQuery}", segmento="${params.segmento ?? ''}"). Segmentos disponibles: [${availSegs}]`
            );
        }

        return {
            project: {
                id: matchedProject.id,
                name: String(matchedProject.name ?? matchedProject.label),
            },
            segment: {
                id: matchedSegment.id,
                name: String(matchedSegment.name ?? matchedSegment.label),
            },
        };
    }

    async createFunctionality(
        params: CreateFunctionalitySpec & {
            proyecto?: string;
            projectId?: string | number;
            segmento?: string;
            segmentId?: string | number;
            dryRun?: boolean;
            repositoryId?: string;
        }
    ) {
        const { project, segment } = await this.resolveProjectAndSegment({
            proyecto: params.proyecto,
            projectId: params.projectId,
            segmento: params.segmento,
            segmentId: params.segmentId,
            repositoryId: params.repositoryId,
        });

        const inputsCopy: FieldInputSpec[] = structuredClone(params.inputs ?? []);
        await this.enrichRelationInputs(inputsCopy, params.repositoryId);

        const payload = buildCreateFunctionalityPayload(
            { ...params, inputs: inputsCopy },
            project,
            segment
        );

        const summary = {
            name: payload.name,
            project,
            segment,
            location: payload.location,
            structureLocation: payload.structureLocation,
            moduleType: payload.moduleType,
            available: payload.available,
            fieldsCount: Array.isArray(payload.parametros) ? payload.parametros.length : 0,
            fields: (payload.parametros as Array<Record<string, any>>).map((p) => ({
                columnId: p.columnId,
                titulo: p.titulo,
                tipo: p.tipo,
                obligatorio: p.obligatorio,
            })),
        };

        if (params.dryRun) {
            return {
                type: 'create' as const,
                success: true,
                data: {
                    dryRun: true,
                    summary,
                    payload,
                },
                message:
                    'Dry-run completado: payload validado sin crear nada en Back_360. Confirma con el usuario y vuelve a ejecutar con dryRun: false.',
            };
        }

        const response = await this.client.post('/functionalities/admin', payload, {
            repositoryId: params.repositoryId,
        });
        const created = response?.data ?? response;

        return {
            type: 'create' as const,
            success: true,
            data: {
                dryRun: false,
                createdId: created?._id ?? created?.id ?? null,
                moduleId: created?.moduleId ?? null,
                structureLocation: created?.structureLocation ?? payload.structureLocation,
                location: created?.location ?? payload.location,
                functionality: created,
                nextSteps: [
                    'Para hacer visible este módulo en el menú de un cliente/rol ejecuta oberon_clients_assign_module y luego oberon_roles_assign_module.',
                ],
            },
            message: `Funcionalidad "${payload.name}" creada exitosamente en ${payload.location}.`,
        };
    }

    async updateFunctionality(
        params: UpdateFunctionalityPatch & {
            idFuncionalidad: string;
            dryRun?: boolean;
            repositoryId?: string;
        }
    ) {
        const existing = await this.getFunctionalityById(
            params.idFuncionalidad,
            params.repositoryId
        );
        if (!existing) {
            throw new Error(
                `No se encontró la funcionalidad con ID "${params.idFuncionalidad}".`
            );
        }

        const assocResp = await this.getAssociatedRecords(
            params.idFuncionalidad,
            params.repositoryId
        );
        const associatedRecords = Number((assocResp.data as any)?.associatedRecords ?? 0);

        const patchCopy: UpdateFunctionalityPatch = structuredClone(params);
        await this.enrichRelationInputs(patchCopy.agregarCampos, params.repositoryId);
        if (patchCopy.actualizarCampos) {
            const relUpdates = patchCopy.actualizarCampos.filter(
                (f) => f.tipo && normalizeParamType(f.tipo) === 'desplegable-automatico' && f.selectedModule
            ) as FieldInputSpec[];
            await this.enrichRelationInputs(relUpdates, params.repositoryId);
        }

        const { payload, diffSummary } = mergeUpdateFunctionalityPayload(
            existing,
            patchCopy,
            associatedRecords
        );

        if (params.dryRun) {
            return {
                type: 'update' as const,
                success: true,
                data: {
                    dryRun: true,
                    idFuncionalidad: params.idFuncionalidad,
                    associatedRecords,
                    diffSummary,
                    payload,
                },
                message:
                    'Dry-run de actualización completado sin modificar Back_360. Revisa diffSummary y confirma con dryRun: false.',
            };
        }

        const response = await this.client.put(
            `/functionalities/admin/${params.idFuncionalidad}`,
            payload,
            { repositoryId: params.repositoryId }
        );
        const updated = response?.data ?? response;

        return {
            type: 'update' as const,
            success: true,
            data: {
                dryRun: false,
                idFuncionalidad: params.idFuncionalidad,
                associatedRecords,
                diffSummary,
                functionality: updated,
            },
            message: `Funcionalidad "${payload.name}" actualizada exitosamente.`,
        };
    }
}
