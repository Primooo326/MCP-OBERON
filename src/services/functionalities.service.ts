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
}
