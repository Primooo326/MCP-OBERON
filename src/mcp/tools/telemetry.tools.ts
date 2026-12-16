import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { TelemetryService } from '../../services/telemetry.service.js';
import { repositoryIdShape, telemetryOutputShape } from '../schemas.js';
import { registerOberonTool } from '../toolHelpers.js';

export function registerTelemetryTools(server: McpServer, service: TelemetryService): void {
    registerOberonTool(
        server,
        {
            name: 'oberon_vehicle_temperature_status',
            title: 'Verificar Temperatura de Vehículo',
            description:
                'Consulta lecturas recientes o históricas de temperatura de un vehículo por su placa usando el endpoint nativo de Mapa Operativo (con fallback opcional).',
            inputSchema: {
                placa: z
                    .string()
                    .min(1)
                    .describe('Placa del vehículo a consultar.')
                    .transform((val) => val.toUpperCase().trim()),
                startDate: z
                    .string()
                    .optional()
                    .describe('Fecha inicial opcional (ISO o YYYY-MM-DD) para histórico.'),
                endDate: z
                    .string()
                    .optional()
                    .describe('Fecha final opcional (ISO o YYYY-MM-DD) para histórico.'),
                ...repositoryIdShape,
            },
            outputSchema: telemetryOutputShape,
            annotations: {
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
            },
        },
        async (args) => service.getVehicleTemperature(args)
    );

    registerOberonTool(
        server,
        {
            name: 'oberon_vehicle_gps_status',
            title: 'Verificar Ubicación GPS de Vehículo',
            description:
                'Consulta el estado y última ubicación GPS (latitud, longitud, velocidad, fecha) de un vehículo por su placa.',
            inputSchema: {
                placa: z
                    .string()
                    .min(1)
                    .describe('Placa del vehículo a consultar.')
                    .transform((val) => val.toUpperCase().trim()),
                ...repositoryIdShape,
            },
            outputSchema: telemetryOutputShape,
            annotations: {
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
            },
        },
        async (args) => service.getVehicleGps(args)
    );
}
