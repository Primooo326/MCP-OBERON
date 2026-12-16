import pino, { type Logger } from 'pino';

let rootLogger: Logger | null = null;

/**
 * Crea o devuelve el logger JSON estructurado (pino) con redacción de credenciales.
 */
export function createLogger(level?: string): Logger {
    const resolvedLevel =
        level ??
        (process.env.NODE_ENV === 'test' ? 'silent' : process.env.LOG_LEVEL || 'info');

    return pino({
        level: resolvedLevel,
        base: {
            service: 'oberon-mcp-server',
            version: '2.0.0',
        },
        timestamp: pino.stdTimeFunctions.isoTime,
        redact: {
            paths: [
                'req.headers.authorization',
                'req.headers["x-api-key"]',
                '*.token',
                '*.apiKey',
                '*.authorization',
                '*.password',
                '*.watchWord',
                '*.connectionString',
                '*.AZURE_STORAGE_CONNECTION_STRING',
            ],
            censor: '[REDACTED]',
        },
    });
}

export function getLogger(): Logger {
    if (!rootLogger) {
        rootLogger = createLogger();
    }
    return rootLogger;
}

export function setRootLogger(logger: Logger): void {
    rootLogger = logger;
}
