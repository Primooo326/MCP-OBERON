import { jest } from '@jest/globals';
import type { OberonClient } from '../../src/http/oberonClient.js';
import { ProjectContextService } from '../../src/services/projectContext.service.js';

describe('ProjectContextService', () => {
    it('compone el contexto, segmentos, grafo de dependencias y deep-dive desde Back_360', async () => {
        const mockClient: OberonClient = {
            get: jest.fn(async (url: string) => {
                if (url === '/core/projects/findAllProject') {
                    return {
                        data: [{ id: 12, name: 'Tracking', label: 'Tracking Flotas', description: 'Logística' }],
                    };
                }
                if (url === '/core/projects/findAllSegments/12') {
                    return {
                        data: [
                            {
                                id: 100,
                                name: 'Operación en Ruta',
                                modules: [{ _id: 'f1', name: 'vehiculos' }, { _id: 'f2', name: 'itinerarios' }],
                            },
                        ],
                    };
                }
                return { data: [] };
            }) as any,
            post: jest.fn(async (url: string) => {
                if (url === '/functionalities/admin/findAllFilters') {
                    return {
                        data: [
                            {
                                _id: 'f1',
                                name: 'vehiculos',
                                label: 'Vehículos',
                                moduleType: 1,
                                parametros: [{ columnId: 'c_placa', titulo: 'PLACA', tipo: 'text', obligatorio: true }],
                            },
                            {
                                _id: 'f2',
                                name: 'itinerarios',
                                label: 'Itinerarios',
                                moduleType: 2,
                                parametros: [
                                    {
                                        columnId: 'c_veh',
                                        titulo: 'VEHICULO',
                                        tipo: 'desplegable-automatico',
                                        selectedModule: 'f1',
                                    },
                                ],
                            },
                        ],
                    };
                }
                return { data: [] };
            }) as any,
            put: jest.fn() as any,
            delete: jest.fn() as any,
        };

        const service = new ProjectContextService(mockClient);
        const result = await service.getProjectContext({
            proyecto: 'tracking',
            modulo: 'vehiculos',
        });

        expect(result.project?.id).toBe(12);
        expect(result.segments).toHaveLength(1);
        expect(result.modulesCount).toBe(2);
        expect(result.edges).toEqual([
            {
                from: 'Itinerarios',
                to: 'Vehículos',
                label: 'VEHICULO',
                type: 'desplegable-automatico',
            },
        ]);
        expect(result.moduleDeepDive?.name).toBe('vehiculos');
        expect((result.moduleDeepDive?.incomingRelations as any[])).toHaveLength(1);
    });
});
