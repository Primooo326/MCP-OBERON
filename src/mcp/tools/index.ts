import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { AppConfig } from '../../config/env.js';
import type { OberonClient } from '../../http/oberonClient.js';
import { ClientsService } from '../../services/clients.service.js';
import { FunctionalitiesService } from '../../services/functionalities.service.js';
import { PermissionsService } from '../../services/permissions.service.js';
import { ProjectContextService } from '../../services/projectContext.service.js';
import { ProjectsService } from '../../services/projects.service.js';
import { RolesService } from '../../services/roles.service.js';
import { TelemetryService } from '../../services/telemetry.service.js';
import { UsersService } from '../../services/users.service.js';
import { WhatsappService } from '../../services/whatsapp.service.js';
import type { ExcelExporter } from '../../storage/excelExporter.js';
import { registerClientsTools } from './clients.tools.js';
import { registerFunctionalitiesTools } from './functionalities.tools.js';
import { registerPermissionsTools } from './permissions.tools.js';
import { registerProjectsTools } from './projects.tools.js';
import { registerRolesTools } from './roles.tools.js';
import { registerTelemetryTools } from './telemetry.tools.js';
import { registerUsersTools } from './users.tools.js';
import { registerWhatsappTools } from './whatsapp.tools.js';

export interface OberonServices {
    functionalities: FunctionalitiesService;
    projects: ProjectsService;
    projectContext: ProjectContextService;
    users: UsersService;
    clients: ClientsService;
    roles: RolesService;
    permissions: PermissionsService;
    telemetry: TelemetryService;
    whatsapp: WhatsappService;
}

export function createOberonServices(
    client: OberonClient,
    config: AppConfig,
    excelExporter?: ExcelExporter,
    apiBaseUrl?: string
): OberonServices {
    return {
        functionalities: new FunctionalitiesService(client, excelExporter),
        projects: new ProjectsService(client),
        projectContext: new ProjectContextService(client),
        users: new UsersService(client),
        clients: new ClientsService(client),
        roles: new RolesService(client),
        permissions: new PermissionsService(client),
        telemetry: new TelemetryService(client, config, apiBaseUrl),
        whatsapp: new WhatsappService(client, config),
    };
}

export function registerAllTools(server: McpServer, services: OberonServices): void {
    registerFunctionalitiesTools(server, services.functionalities);
    registerProjectsTools(
        server,
        services.projects,
        services.projectContext,
        services.functionalities
    );
    registerUsersTools(server, services.users);
    registerClientsTools(server, services.clients);
    registerRolesTools(server, services.roles);
    registerPermissionsTools(server, services.permissions);
    registerTelemetryTools(server, services.telemetry);
    registerWhatsappTools(server, services.whatsapp);
}
