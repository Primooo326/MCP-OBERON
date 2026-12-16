import type { AppConfig } from '../config/env.js';
import type { OberonClient } from '../http/oberonClient.js';

export class TelemetryService {
    private readonly apiBaseUrl: string;

    constructor(
        private readonly client: OberonClient,
        private readonly config: AppConfig,
        apiBaseUrl?: string
    ) {
        this.apiBaseUrl = (apiBaseUrl || config.API_BASE_URL).replace(/\/+$/, '');
    }

    private async legacyPostDav(functId: string, body: unknown): Promise<any> {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.config.HTTP_TIMEOUT_MS);
        const url = `${this.apiBaseUrl}/functionalities/register/findAllFiltersDav/${functId}?take=1`;

        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${this.config.EXTERNAL_API_KEY}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(body),
                signal: controller.signal,
            });
            if (!response.ok) {
                throw new Error(`Error HTTP legacy telemetry: ${response.status} ${response.statusText}`);
            }
            return await response.json();
        } finally {
            clearTimeout(timer);
        }
    }

    async getVehicleTemperature(params: {
        placa: string;
        startDate?: string;
        endDate?: string;
        repositoryId?: string;
    }) {
        const placa = params.placa.toUpperCase().trim();

        try {
            const nativeResp = await this.client.get(
                `/core/operational-map/getHistoryTemperatureVehicle/${encodeURIComponent(placa)}`,
                {
                    params: {
                        ...(params.startDate ? { startDate: params.startDate } : {}),
                        ...(params.endDate ? { endDate: params.endDate } : {}),
                    },
                    repositoryId: params.repositoryId,
                }
            );
            const nativeData = nativeResp?.data ?? nativeResp;
            const hasRows =
                nativeData && (!Array.isArray(nativeData) || nativeData.length > 0);
            if (hasRows) {
                return {
                    success: true,
                    found: true,
                    source: 'native-operational-map' as const,
                    placa,
                    data: nativeData,
                };
            }
        } catch {
            // Intentar fallback legacy si EXTERNAL_API_KEY está configurado
        }

        if (this.config.EXTERNAL_API_KEY) {
            const legacy = await this.legacyPostDav(this.config.FUNCT_ID_TEMPERATURA, {
                filters: {
                    columns: [{ ca995800d0: { label: { equals: placa } } }],
                },
            });
            const items = legacy?.data ?? [];
            return {
                success: items.length > 0,
                found: items.length > 0,
                source: 'legacy-findAllFiltersDav' as const,
                placa,
                data: items,
                ...(items.length === 0
                    ? { message: `No se encontraron lecturas de temperatura para la placa ${placa}.` }
                    : {}),
            };
        }

        return {
            success: false,
            found: false,
            source: 'native-operational-map' as const,
            placa,
            data: null,
            message: `La placa ${placa} no reporta lecturas de temperatura en Oberon.`,
        };
    }

    async getVehicleGps(params: { placa: string; repositoryId?: string }) {
        const placa = params.placa.toUpperCase().trim();

        try {
            const nativeResp = await this.client.post(
                '/core/operational-map/getPreoperativeMap',
                { plate: placa, placa },
                { repositoryId: params.repositoryId }
            );
            const items: any[] = Array.isArray(nativeResp?.data)
                ? nativeResp.data
                : Array.isArray(nativeResp)
                  ? nativeResp
                  : [];

            const matched = items.find((item) => {
                const candidate = String(
                    item?.plate ?? item?.placa ?? item?.vehiclePlate ?? item?.vehiculo ?? ''
                )
                    .toUpperCase()
                    .trim();
                return candidate === placa;
            });

            if (matched) {
                return {
                    success: true,
                    found: true,
                    source: 'native-operational-map' as const,
                    placa,
                    data: matched,
                };
            }
        } catch {
            // Intentar fallback legacy si EXTERNAL_API_KEY está configurado
        }

        if (!this.config.EXTERNAL_API_KEY) {
            return {
                success: false,
                found: false,
                source: 'native-operational-map' as const,
                placa,
                data: null,
                message: `La placa ${placa} no se encuentra integrada o con reporte GPS activo en Oberon.`,
            };
        }

        const vehJson = await this.legacyPostDav(this.config.FUNCT_ID_VEHICULO, {
            filters: { columns: [{ '91c2de084j': { equals: placa } }] },
        });
        const vehiculo = vehJson?.data?.[0];
        if (!vehiculo) {
            return {
                success: false,
                found: false,
                source: 'legacy-findAllFiltersDav' as const,
                placa,
                data: null,
                message: `Vehículo con placa ${placa} no encontrado.`,
            };
        }

        const senJson = await this.legacyPostDav(this.config.FUNCT_ID_SENSOR, {
            filters: { columns: [{ '641a4300vx': { label: { equals: placa } } }] },
        });
        const sensor = senJson?.data?.[0];
        if (!sensor) {
            return {
                success: false,
                found: false,
                source: 'legacy-findAllFiltersDav' as const,
                placa,
                data: null,
                message: `Sensores para el vehículo ${placa} no encontrados.`,
            };
        }

        const gpsJson = await this.legacyPostDav(this.config.FUNCT_ID_GPS, {
            filters: { columns: [{ '302014002k': { label: { equals: sensor['7ec59900pv'] } } }] },
        });
        const gps = gpsJson?.data?.[0];
        if (!gps) {
            return {
                success: false,
                found: false,
                source: 'legacy-findAllFiltersDav' as const,
                placa,
                data: null,
                message: `Datos de GPS para el sensor del vehículo ${placa} no encontrados.`,
            };
        }

        return {
            success: true,
            found: true,
            source: 'legacy-findAllFiltersDav' as const,
            placa,
            data: {
                vehiculo: {
                    tipo: vehiculo['91c2de021s'],
                    flota: vehiculo['91c2de04aw'],
                },
                sensores: {
                    tipo: sensor['7ec59905p8'],
                    proveedor: sensor['fd60b3003m'],
                    reportaUbicacionGps: sensor['33894800sf'],
                },
                gps: {
                    estado: gps['3020140b4c'],
                    velocidad: gps['30201409fq'],
                    fechaReporte: gps['30201406jl'],
                    ubicacion: gps['70eb3c00mt'],
                },
            },
        };
    }
}
