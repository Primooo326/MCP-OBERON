import ExcelJS from 'exceljs';
import type { BlobStorageService, UploadedBlobResult } from './blobStorage.js';

const MAX_EXCEL_CELL_CHARS = 32767;
const TRUNCATION_SUFFIX = '... [truncado]';
const MAX_SHEET_NAME_CHARS = 31;

/**
 * Sanea el nombre de hoja de Excel: elimina caracteres prohibidos (\ / ? * [ ] :)
 * y recorta a 31 caracteres como exige Excel.
 */
export function sanitizeSheetName(name: string): string {
    const cleaned = (name || '')
        .replace(/[\\/?*[\]:]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_SHEET_NAME_CHARS)
        .trim();
    return cleaned || 'Datos';
}

/**
 * Serializa valores complejos (ej. objetos { label, value } de campos join en Oberon)
 * y trunca cualquier celda por encima del límite estricto de Excel (32,767 caracteres).
 */
export function formatExcelCellValue(value: unknown): string | number | boolean {
    if (value === null || value === undefined) {
        return '';
    }

    if (typeof value === 'number' || typeof value === 'boolean') {
        return value;
    }

    let text: string;
    if (value instanceof Date) {
        text = value.toISOString();
    } else if (typeof value === 'object') {
        const record = value as Record<string, unknown>;
        if ('label' in record || 'value' in record) {
            const candidate = record.label ?? record.value ?? '';
            text = typeof candidate === 'string' ? candidate : JSON.stringify(candidate);
        } else {
            text = JSON.stringify(value);
        }
    } else {
        text = String(value);
    }

    if (text.length > MAX_EXCEL_CELL_CHARS) {
        return text.slice(0, MAX_EXCEL_CELL_CHARS - TRUNCATION_SUFFIX.length) + TRUNCATION_SUFFIX;
    }

    return text;
}

/**
 * Genera libros Excel (.xlsx) en memoria con ExcelJS y los sube a Azure Blob Storage
 * retornando una SAS URL temporal sin usar disco local.
 */
export class ExcelExporter {
    constructor(private readonly blobStorage: BlobStorageService) {}

    async exportRows(
        rows: Record<string, unknown>[],
        filenamePrefix: string = 'export'
    ): Promise<UploadedBlobResult> {
        const workbook = new ExcelJS.Workbook();
        const sheetName = sanitizeSheetName(filenamePrefix);
        const worksheet = workbook.addWorksheet(sheetName);

        if (rows.length > 0) {
            const headerSet = new Set<string>();
            for (const row of rows) {
                for (const key of Object.keys(row)) {
                    headerSet.add(key);
                }
            }
            const headers = Array.from(headerSet);

            worksheet.addRow(headers);
            worksheet.getRow(1).font = { bold: true };

            for (const rowData of rows) {
                const values = headers.map((header) => formatExcelCellValue(rowData[header]));
                worksheet.addRow(values);
            }

            worksheet.columns = headers.map((header) => ({
                width: Math.min(50, Math.max(10, header.length + 2)),
            }));
        } else {
            worksheet.addRow(['Sin datos disponibles']);
        }

        const rawBuffer = await workbook.xlsx.writeBuffer();
        const buffer = Buffer.isBuffer(rawBuffer) ? rawBuffer : Buffer.from(rawBuffer);

        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const safePrefix = sanitizeSheetName(filenamePrefix).replace(/\s+/g, '-').toLowerCase();
        const filename = `${safePrefix}-${timestamp}.xlsx`;

        return await this.blobStorage.uploadExcelBuffer(buffer, filename);
    }
}
