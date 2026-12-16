import { jest } from '@jest/globals';
import { loadEnv } from '../../src/config/env.js';
import type { OberonClient } from '../../src/http/oberonClient.js';
import { TelemetryService } from '../../src/services/telemetry.service.js';

describe('TelemetryService', () => {
    const config = loadEnv({
        API_BASE_URL: 'https://api.test.oberon360.com/api',
        NODE_ENV: 'test',
        EXTERNAL_API_KEY: 'ext-key-test',
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('prioriza el endpoint nativo de temperatura en OperationalMap', async () => {
        const mockClient: OberonClient = {
            get: jest.fn(async () => ({
                data: [{ placa: 'ABC123', temperatura: -4.2, fecha: '2026-12-16T10:00:00Z' }],
            })) as any,
            post: jest.fn() as any,
            put: jest.fn() as any,
            delete: jest.fn() as any,
        };

        const service = new TelemetryService(mockClient, config);
        const res = await service.getVehicleTemperature({
            placa: ' abc123 ',
            startDate: '2026-12-15',
            endDate: '2026-12-16',
        });

        expect(res.success).toBe(true);
        expect(res.source).toBe('native-operational-map');
        expect(res.placa).toBe('ABC123');
        expect(mockClient.get).toHaveBeenCalledWith(
            '/core/operational-map/getHistoryTemperatureVehicle/ABC123',
            expect.objectContaining({
                params: { startDate: '2026-12-15', endDate: '2026-12-16' },
            })
        );
    });

    it('usa fallback legacy de GPS si getPreoperativeMap no encuentra la placa y existe EXTERNAL_API_KEY', async () => {
        const mockClient: OberonClient = {
            get: jest.fn() as any,
            post: jest.fn(async () => ({ data: [] })) as any,
            put: jest.fn() as any,
            delete: jest.fn() as any,
        };

        const fetchSpy = jest
            .spyOn(globalThis, 'fetch')
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({ data: [{ '91c2de021s': 'Camion', '91c2de04aw': 'Flota A' }] }),
            } as any)
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({
                    data: [{ '7ec59900pv': 'sen_1', '7ec59905p8': 'GPS', fd60b3003m: 'ProvX', '33894800sf': true }],
                }),
            } as any)
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({
                    data: [{ '3020140b4c': 'En movimiento', '30201409fq': '65km/h', '30201406jl': '2026-12-16', '70eb3c00mt': 'Bogotá' }],
                }),
            } as any);

        const service = new TelemetryService(mockClient, config);
        const res = await service.getVehicleGps({ placa: 'XYZ123' });

        expect(fetchSpy).toHaveBeenCalledTimes(3);
        expect(res.success).toBe(true);
        expect(res.source).toBe('legacy-findAllFiltersDav');
        expect((res.data as any).gps.velocidad).toBe('65km/h');
    });
});
