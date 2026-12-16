import {
    buildCreateFunctionalityPayload,
    buildFormLayout,
    buildParametros,
    generateColumnId,
    mergeUpdateFunctionalityPayload,
    normalizeParamType,
    SYSTEM_COLUMN_IDS,
    VALID_PARAM_TYPES,
} from '../../src/services/functionalityBuilder.js';

describe('functionalityBuilder', () => {
    it('generateColumnId produce IDs de 10 caracteres únicos fuera de SYSTEM_COLUMN_IDS', () => {
        const existing = new Set<string>(['existing123', ...SYSTEM_COLUMN_IDS]);
        const generated = new Set<string>();

        for (let i = 0; i < 50; i++) {
            const id = generateColumnId(existing);
            expect(id.length).toBe(10);
            expect(SYSTEM_COLUMN_IDS.has(id)).toBe(false);
            expect(generated.has(id)).toBe(false);
            generated.add(id);
        }
    });

    it('soporta todos los 21 tipos reales de Front_360 y normaliza aliases comunes', () => {
        for (const t of VALID_PARAM_TYPES) {
            expect(normalizeParamType(t)).toBe(t);
        }
        expect(normalizeParamType('select')).toBe('desplegable-personalizado');
        expect(normalizeParamType('relation')).toBe('desplegable-automatico');
        expect(normalizeParamType('datetime')).toBe('date-time');
        expect(normalizeParamType('boolean')).toBe('checkbox');
        expect(normalizeParamType('ubicacion')).toBe('ubication');
        expect(normalizeParamType('signature')).toBe('firma');
        expect(normalizeParamType('join')).toBe('JOIN');
        expect(normalizeParamType('rol')).toBe('Rol');
        expect(() => normalizeParamType('tipo_inventado')).toThrow(/Tipo de campo inválido/);
    });

    it('buildParametros valida reglas por tipo, títulos duplicados y enlace JOIN -> desplegable-automatico', () => {
        expect(() =>
            buildParametros([
                { titulo: 'Placa', tipo: 'text' },
                { titulo: 'placa', tipo: 'text' },
            ])
        ).toThrow(/duplicado/i);

        expect(() =>
            buildParametros([{ titulo: 'Estado', tipo: 'desplegable-personalizado' }])
        ).toThrow(/al menos una opción/i);

        expect(() =>
            buildParametros([{ titulo: 'Vehículo', tipo: 'desplegable-automatico' }])
        ).toThrow(/selectedModule/i);

        expect(() =>
            buildParametros([
                {
                    titulo: 'Marca Vehículo',
                    tipo: 'JOIN',
                    JOINField: 'Inexistente',
                    JOINValue: 'col_marca',
                },
            ])
        ).toThrow(/desplegable-automatico/i);

        const params = buildParametros([
            { titulo: 'Vehículo', tipo: 'desplegable-automatico', selectedModule: 'mod_veh' },
            { titulo: 'Modelo', tipo: 'JOIN', JOINField: 'vehículo', JOINValue: 'col_modelo' },
            { titulo: 'Estado', tipo: 'desplegable-personalizado', opciones: ['Bueno', 'Malo'] },
            { titulo: 'Evidencia', tipo: 'file' },
            { titulo: 'Fecha', tipo: 'date-time' },
            { titulo: 'Costo', tipo: 'number', isCurrency: true, autoincremental: true },
            { titulo: 'Aprobado', tipo: 'checkbox', chackboxAutomatic: true },
            { titulo: 'Sitio', tipo: 'ubication', markerColor: '#123456', geofence: true },
            { titulo: 'Total', tipo: 'formula', valueFormula: 'Costo * 1.19' },
        ]);

        const joinParam = params.find((p) => p.titulo === 'Modelo');
        expect(joinParam?.JOINField).toBe('Vehículo');
        expect(joinParam?.selectedModule).toBe('mod_veh');

        const fileParam = params.find((p) => p.titulo === 'Evidencia');
        expect(fileParam?.accept).toEqual(['png', 'jpg', 'pdf']);
        expect(fileParam?.maxLength).toBe('3');

        const dateParam = params.find((p) => p.titulo === 'Fecha');
        expect(dateParam?.dateFormat).toBe('dd/mm/yyyy hh:mm');

        const numParam = params.find((p) => p.titulo === 'Costo');
        expect(numParam?.currencyType).toBe('COP');
        expect(numParam?.autoincremental).toBe(true);
        expect(numParam?.nextAutoincrementValue).toBe(1);

        const chkParam = params.find((p) => p.titulo === 'Aprobado');
        expect(chkParam?.firstValue).toBe('false');

        const ubiParam = params.find((p) => p.titulo === 'Sitio');
        expect(ubiParam?.markerColor).toBe('#123456');
        expect(ubiParam?.geofence).toBe(true);
    });

    it('buildFormLayout genera grilla de 12 columnas con ancho 12 para tipos amplios y pares de 6 para estándar', () => {
        const params = buildParametros([
            { titulo: 'Placa', tipo: 'text' },
            { titulo: 'Fecha', tipo: 'date' },
            { titulo: 'Observaciones', tipo: 'textarea' },
            { titulo: 'Kilometraje', tipo: 'number' },
        ]);

        const layout = buildFormLayout(params);
        expect(layout.sections).toHaveLength(1);
        const rows = layout.sections[0].rows;
        expect(rows).toHaveLength(3);
        expect(rows[0].columns.map((c) => c.width)).toEqual([6, 6]);
        expect(rows[1].columns.map((c) => c.width)).toEqual([12]);
        expect(rows[2].columns.map((c) => c.width)).toEqual([12]);
    });

    it('buildCreateFunctionalityPayload genera CreateFuncDto completo con MAYÚSCULAS, structureLocation y workflow', () => {
        const payload = buildCreateFunctionalityPayload(
            {
                name: 'Inspección Vehicular',
                description: 'Control diario preoperacional de vehículos en ruta',
                moduleType: 2,
                inputs: [
                    { titulo: 'Placa', tipo: 'text', obligatorio: true },
                    { titulo: 'Foto', tipo: 'file', accept: ['jpg', 'png'], maxLength: 2 },
                ],
                moduleStates: ['Pendiente', { name: 'Aprobado', color: '#22c55e' }],
                uniqueIndexes: [{ name: 'UX Placa', columns: ['Placa'] }],
            },
            { id: 12, name: 'Tracking' },
            { id: 100, name: 'Operación' }
        );

        expect(payload.name).toBe('INSPECCIÓN VEHICULAR');
        expect(payload.location).toBe('tracking/operación/inspección vehicular');
        expect(payload.structureLocation).toBe('12/100/Inspección Vehicular');
        expect(payload.moduleStates).toEqual([
            { name: 'Pendiente', color: '#3b82f6' },
            { name: 'Aprobado', color: '#22c55e' },
        ]);
        const order = payload.orderAndVisible as string[];
        expect(order).toContain('_workflow_status');
        expect(order).toContain('_insert_date');
        expect((payload.uniqueIndexes as any[])[0].columns).toEqual([
            (payload.parametros as any[])[0].columnId,
        ]);
    });

    it('mergeUpdateFunctionalityPayload preserva columnIds, advancedConfiguration y bloquea borrado con datos', () => {
        const existing = {
            _id: 'func_existing',
            __v: 3,
            name: 'INSPECCIONES',
            description: 'Módulo de inspecciones',
            location: 'tracking/operacion/inspecciones',
            structureLocation: '12/100/func_existing',
            moduleType: 1,
            discriminatedLocation: false,
            icon: 'mdi:check',
            available: 'Web',
            advancedConfiguration: { emitWhatsapp: [{ workflowId: 'w1' }] },
            etlConfig: { enabled: true, tableName: 'INSPECCIONES', columns: [] },
            parametros: [
                {
                    columnId: 'col_placa1',
                    titulo: 'PLACA',
                    tipo: 'text',
                    icon: '',
                    obligatorio: true,
                    minLength: '',
                    maxLength: '',
                    referencia: '',
                    displayField: '',
                    firstValue: '',
                    blockEdition: false,
                    visible: true,
                },
            ],
            orderAndVisible: ['col_placa1', '_insert_date'],
            orderAndVisibleApp: ['col_placa1'],
            layout: buildFormLayout([
                {
                    columnId: 'col_placa1',
                    titulo: 'PLACA',
                    tipo: 'text',
                    icon: '',
                    obligatorio: true,
                    minLength: '',
                    maxLength: '',
                    referencia: '',
                    displayField: '',
                    firstValue: '',
                    blockEdition: false,
                    visible: true,
                },
            ]),
        };

        // Bloquea eliminar cuando hay registros asociados
        expect(() =>
            mergeUpdateFunctionalityPayload(existing, { eliminarCampos: ['PLACA'] }, 15)
        ).toThrow(/15 registros asociados/);

        // Permite editar título preservando columnId y agregar un campo nuevo preservando advancedConfiguration
        const { payload, diffSummary } = mergeUpdateFunctionalityPayload(
            existing,
            {
                actualizarCampos: [{ target: 'PLACA', titulo: 'PLACA VEHÍCULO', obligatorio: true }],
                agregarCampos: [{ titulo: 'CONDUCTOR', tipo: 'text' }],
            },
            15
        );

        expect(payload._id).toBeUndefined();
        expect(payload.advancedConfiguration).toEqual(existing.advancedConfiguration);
        expect(payload.etlConfig).toEqual(existing.etlConfig);
        const params = payload.parametros as any[];
        expect(params[0].columnId).toBe('col_placa1');
        expect(params[0].titulo).toBe('PLACA VEHÍCULO');
        expect(params[1].titulo).toBe('CONDUCTOR');
        expect(diffSummary.updatedFields).toHaveLength(1);
        expect(diffSummary.addedFields).toHaveLength(1);
    });
});
