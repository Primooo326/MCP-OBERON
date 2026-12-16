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
                if (url === '/functionalities/admin/f1/associated-records') {
                    return { data: { associatedRecords: 42 } };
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
        expect(result.moduleDeepDive?.associatedRecords).toBe(42);
        expect((result.moduleDeepDive?.incomingRelations as any[])).toHaveLength(1);
    });

    it('soporta paginación completa, estados/automatizaciones con redacción de secretos, conteo y permisos', async () => {
        const mockPost = jest.fn(async (_url: string, _body: any, config: any) => {
            const page = config?.params?.page ?? 1;
            if (page === 1) {
                return {
                    data: [
                        {
                            _id: 'f_pag1',
                            moduleId: 501,
                            name: 'DESPACHOS',
                            moduleType: 2,
                            structureLocation: '12/100/f_pag1',
                            moduleStates: ['Abierto', { name: 'Cerrado', color: '#10b981' }],
                            stateTransitions: [
                                {
                                    fromState: 'Abierto',
                                    toState: 'Cerrado',
                                    roles: ['Supervisor'],
                                    executionMethod: { method: 'protocol' },
                                },
                            ],
                            advancedConfiguration: {
                                alertManagementList: [
                                    {
                                        name: 'Notificar Cierre',
                                        active: true,
                                        triggerAction: 'edit',
                                        operationType: 'webhook',
                                    },
                                ],
                                webhookConfig: [
                                    {
                                        httpMethod: 'POST',
                                        url: 'https://hooks.example.com/despachos',
                                        requiresToken: true,
                                        token: 'SECRET_TOKEN_DO_NOT_LEAK',
                                        payloadMode: 'custom',
                                    },
                                ],
                            },
                            parametros: [{ columnId: 'c1', titulo: 'CODIGO', tipo: 'text' }],
                        },
                    ],
                    meta: { page: 1, pageCount: 2, hasNextPage: true },
                };
            }
            return {
                data: [
                    {
                        _id: 'f_pag2',
                        moduleId: 502,
                        name: 'VEHICULOS',
                        moduleType: 1,
                        structureLocation: '12/100/f_pag2',
                        parametros: [{ columnId: 'c2', titulo: 'PLACA', tipo: 'text' }],
                    },
                ],
                meta: { page: 2, pageCount: 2, hasNextPage: false },
            };
        });

        const mockClient: OberonClient = {
            get: jest.fn(async (url: string) => {
                if (url === '/core/projects/findAllProject') {
                    return { data: [{ id: 12, name: 'Tracking' }] };
                }
                if (url === '/core/projects/findAllSegments/12') {
                    return { data: [{ id: 100, name: 'Ruta', modules: [] }] };
                }
                if (url === '/functionalities/admin/f_pag1/associated-records') {
                    return { data: { associatedRecords: 120 } };
                }
                if (url === '/functionalities/admin/f_pag2/associated-records') {
                    return { data: { associatedRecords: 15 } };
                }
                if (url === '/core/roles/findModulesClients') {
                    return {
                        data: [{ moduleId: 501, roleName: 'Supervisor' }],
                    };
                }
                return { data: [] };
            }) as any,
            post: mockPost as any,
            put: jest.fn() as any,
            delete: jest.fn() as any,
        };

        const service = new ProjectContextService(mockClient);
        const result = await service.getProjectContext({
            proyecto: 'tracking',
            incluirConteoRegistros: true,
            incluirPermisos: true,
        });

        expect(mockPost).toHaveBeenCalledTimes(2);
        expect(result.totalTenantFunctionalitiesScanned).toBe(2);
        expect(result.modulesCount).toBe(2);
        const despacho = result.modules.find((m) => m._id === 'f_pag1');
        expect(despacho?.segment).toBe('Ruta');
        expect(despacho?.associatedRecords).toBe(120);
        expect(despacho?.workflow?.states).toHaveLength(2);
        expect(despacho?.workflow?.transitions[0].fromState).toBe('Abierto');
        expect(despacho?.automations?.alertManagementRules).toHaveLength(1);
        expect(JSON.stringify(result)).not.toContain('SECRET_TOKEN_DO_NOT_LEAK');
        expect(result.rolesMatrix).toEqual([{ moduleId: 501, roleName: 'Supervisor' }]);
    });
});
