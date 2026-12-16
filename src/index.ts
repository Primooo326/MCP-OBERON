import { loadEnv } from './config/env.js';
import { AuthValidator } from './http/authValidator.js';
import { createServerFactory } from './mcp/serverFactory.js';
import { createLogger, setRootLogger } from './observability/logger.js';
import { AzureBlobStorageService } from './storage/blobStorage.js';
import { createApp } from './transport/app.js';

const config = loadEnv();
const logger = createLogger(config.LOG_LEVEL);
setRootLogger(logger);

const authValidator = new AuthValidator({
    apiBaseUrl: config.API_BASE_URL,
    cacheTtlMs: config.JWT_VALIDATION_CACHE_TTL_MS,
    timeoutMs: config.HTTP_TIMEOUT_MS,
});

const blobStorage = new AzureBlobStorageService({
    connectionString: config.AZURE_STORAGE_CONNECTION_STRING,
    containerName: config.AZURE_STORAGE_CONTAINER,
    sasTtlMinutes: config.AZURE_STORAGE_SAS_TTL_MINUTES,
});

const serverFactory = createServerFactory({
    config,
    blobStorage,
});

const { app, mcpHandle } = createApp({
    config,
    authValidator,
    blobStorage,
    serverFactory,
});

const httpServer = app.listen(config.PORT, config.HOST, () => {
    logger.info(
        {
            host: config.HOST,
            port: config.PORT,
            transportMode: config.MCP_TRANSPORT_MODE,
            apiBaseUrl: config.API_BASE_URL,
            blobStorageConfigured: blobStorage.isConfigured(),
        },
        `Servidor MCP de Oberon 360 iniciado en http://${config.HOST}:${config.PORT}/mcp`
    );
});

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;

    logger.info({ signal }, 'Iniciando apagado ordenado del servidor MCP...');

    const forceExitTimer = setTimeout(() => {
        logger.error('Tiempo límite de apagado alcanzado; forzando salida.');
        process.exit(1);
    }, 10000);
    forceExitTimer.unref();

    try {
        await mcpHandle.closeAllSessions();
        await new Promise<void>((resolve, reject) => {
            httpServer.close((err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        logger.info('Servidor MCP apagado limpiamente.');
        process.exit(0);
    } catch (error) {
        logger.error({ err: error }, 'Error durante el apagado del servidor');
        process.exit(1);
    }
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'Uncaught Exception');
});

process.on('unhandledRejection', (reason) => {
    logger.error({ reason }, 'Unhandled Rejection');
});
