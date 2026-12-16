import ExcelJS from 'exceljs';
import type { BlobStorageService, UploadedBlobResult } from '../../src/storage/blobStorage.js';
import {
    ExcelExporter,
    formatExcelCellValue,
    sanitizeSheetName,
} from '../../src/storage/excelExporter.js';

describe('ExcelExporter', () => {
    it('sanea nombres de hoja inválidos o mayores a 31 caracteres', () => {
        expect(sanitizeSheetName('Reporte: [A/B\\C*?] 2026 Muy Largo Para Excel')).toHaveLength(31);
        expect(sanitizeSheetName('Reporte: [A/B\\C*?]')).toBe('Reporte A B C');
        expect(sanitizeSheetName('***')).toBe('Datos');
    });

    it('serializa objetos {label, value} y trunca celdas mayores a 32767 caracteres', () => {
        expect(formatExcelCellValue({ label: 'Bogotá', value: 'BOG-01' })).toBe('Bogotá');
        expect(formatExcelCellValue({ value: 'ONLY-VAL' })).toBe('ONLY-VAL');
        expect(formatExcelCellValue(null)).toBe('');

        const oversized = 'A'.repeat(35000);
        const formatted = formatExcelCellValue(oversized) as string;
        expect(formatted.length).toBeLessThanOrEqual(32767);
        expect(formatted.endsWith('... [truncado]')).toBe(true);
    });

    it('genera un buffer xlsx válido en memoria y lo sube al BlobStorageService', async () => {
        let capturedBuffer: Buffer | null = null;
        let capturedFilename = '';

        const fakeBlobStorage: BlobStorageService = {
            isConfigured: () => true,
            async uploadExcelBuffer(buffer: Buffer, filename: string): Promise<UploadedBlobResult> {
                capturedBuffer = buffer;
                capturedFilename = filename;
                return {
                    filename,
                    blobPath: `exports/2026-12-16/${filename}`,
                    url: `https://lake.blob.core.windows.net/mcp-exports/${filename}?sv=sas`,
                    expiresAt: '2026-12-16T20:00:00.000Z',
                };
            },
        };

        const exporter = new ExcelExporter(fakeBlobStorage);
        const result = await exporter.exportRows(
            [
                { PLACA: 'ABC123', ESTADO: { label: 'En Ruta', value: '1' } },
                { PLACA: 'XYZ999', EXTRA: 'dato' },
            ],
            'Vehículos: Activos/2026'
        );

        expect(result.url).toContain('?sv=sas');
        expect(capturedFilename).toMatch(/\.xlsx$/);
        expect(capturedBuffer).not.toBeNull();

        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(capturedBuffer! as any);
        const ws = wb.worksheets[0];
        expect(ws.name).toBe('Vehículos Activos 2026');
        expect(ws.getRow(1).values).toEqual([undefined, 'PLACA', 'ESTADO', 'EXTRA']);
        expect(ws.getRow(2).values).toEqual([undefined, 'ABC123', 'En Ruta', '']);
        expect(ws.getRow(3).values).toEqual([undefined, 'XYZ999', '', 'dato']);
    });
});
