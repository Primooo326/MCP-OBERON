import {
    buildFieldMaps,
    mapRecordColumnsToTitles,
    resolveFieldKey,
    translateFilterKeys,
    translateRecordPayloadKeys,
} from '../../src/services/filterTranslator.js';

describe('filterTranslator', () => {
    const maps = buildFieldMaps([
        { columnId: 'col_fecha', titulo: 'FECHA ENTRADA', tipo: 'date-time' },
        { columnId: 'col_estado', titulo: 'ESTADO', tipo: 'desplegable-automatico' },
        { columnId: 'col_placa', titulo: 'PLACA VEHICULO', tipo: 'text' },
    ]);

    it('traduce títulos exactos y normalizados a columnId preservando operadores lógicos y fechas nativas', () => {
        const input = {
            $and: [
                { 'FECHA ENTRADA': { between: ['2026-01-01', '2026-01-31'] } },
                { '  estado  ': { equals: 'Activo' } },
                { col_placa: { contains: 'ABC' } },
            ],
        };

        const translated = translateFilterKeys(input, maps);

        expect(translated).toEqual({
            $and: [
                { col_fecha: { between: ['2026-01-01', '2026-01-31'] } },
                { col_estado: { equals: 'Activo' } },
                { col_placa: { contains: 'ABC' } },
            ],
        });
    });

    it('resuelve claves desconocidas sin alterarlas y mapea registros a títulos para Excel', () => {
        expect(resolveFieldKey('PLACA VEHICULO', maps)).toBe('col_placa');
        expect(resolveFieldKey('_insert_date', maps)).toBe('_insert_date');

        const payload = translateRecordPayloadKeys(
            { ESTADO: 'Cerrado', _id: '123' },
            maps
        );
        expect(payload).toEqual({ col_estado: 'Cerrado', _id: '123' });

        const titled = mapRecordColumnsToTitles(
            { col_estado: 'Cerrado', col_placa: 'XYZ123', _id: '123' },
            maps.fieldsMap
        );
        expect(titled).toEqual({
            ESTADO: 'Cerrado',
            'PLACA VEHICULO': 'XYZ123',
            _id: '123',
        });
    });
});
