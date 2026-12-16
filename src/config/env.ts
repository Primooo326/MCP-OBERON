import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

loadDotenv();

export type OberonEnvName = 'prod' | 'qa' | 'dev';

export class InvalidOberonEnvError extends Error {
    constructor(rawEnv: string) {
        super(
            `Ambiente '${rawEnv}' no soportado. Valores permitidos: prod, qa, dev.`
        );
        this.name = 'InvalidOberonEnvError';
    }
}

const optionalUrlWithDefault = (defaultUrl: string) =>
    z
        .string()
        .trim()
        .optional()
        .transform((val) => (val && val.length > 0 ? val : defaultUrl))
        .pipe(z.string().url())
        .transform((url) => url.replace(/\/+$/, ''));

const envSchema = z.object({
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    HOST: z.string().trim().min(1).default('0.0.0.0'),
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    LOG_LEVEL: z
        .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
        .default('info'),
    API_BASE_URL: z
        .string()
        .trim()
        .url('API_BASE_URL debe ser una URL válida')
        .transform((url) => url.replace(/\/+$/, '')),
    API_BASE_URL_PROD: optionalUrlWithDefault('https://api.oberon360.com/api'),
    API_BASE_URL_QA: optionalUrlWithDefault('https://api-qa.oberon360.com/api'),
    API_BASE_URL_DEV: optionalUrlWithDefault('https://api.dev.oberon360.com/api'),
    DEFAULT_OBERON_ENV: z
        .string()
        .trim()
        .optional()
        .transform((val) => (val ? val.toLowerCase() : undefined))
        .pipe(z.enum(['prod', 'qa', 'dev']).optional()),
    HTTP_TIMEOUT_MS: z.coerce.number().int().min(500).max(120000).default(15000),
    MCP_TRANSPORT_MODE: z.enum(['stateless', 'stateful']).default('stateless'),
    CORS_ALLOWED_ORIGINS: z
        .string()
        .optional()
        .default('')
        .transform((val) =>
            val
                .split(',')
                .map((item) => item.trim())
                .filter(Boolean)
        ),
    JWT_VALIDATION_CACHE_TTL_MS: z.coerce.number().int().min(0).max(3600000).default(60000),
    AZURE_STORAGE_CONNECTION_STRING: z.string().trim().optional().default(''),
    AZURE_STORAGE_CONTAINER: z.string().trim().min(1).default('mcp-exports'),
    AZURE_STORAGE_SAS_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(60),
    EXTERNAL_API_KEY: z.string().trim().optional().default(''),
    WHA_API_URL: z
        .string()
        .trim()
        .url()
        .default('https://wha.oberon360.com/api/wha/send'),
    FUNCT_ID_TEMPERATURA: z.string().trim().default('68640ae722068f1bff55f76a'),
    FUNCT_ID_GPS: z.string().trim().default('68483d789596d9d122f7222a'),
    FUNCT_ID_VEHICULO: z.string().trim().default('68192b4aa8179b37f7eff226'),
    FUNCT_ID_SENSOR: z.string().trim().default('68192cc7a8179b37f7f004e6'),
    PUBLIC_BASE_URL: z
        .string()
        .trim()
        .optional()
        .default('')
        .transform((val) => val.replace(/\/+$/, '')),
    OAUTH_SECRET: z.string().trim().optional().default(''),
    OAUTH_ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(300).max(86400).default(82800),
});

export type AppConfig = z.infer<typeof envSchema>;

export function resolvePublicBaseUrl(config: AppConfig): string {
    if (config.PUBLIC_BASE_URL) {
        return config.PUBLIC_BASE_URL;
    }
    return config.NODE_ENV === 'production'
        ? 'https://mcp.oberon360.com'
        : `http://localhost:${config.PORT}`;
}

function normalizeEnvAlias(raw: string): OberonEnvName | null {
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'prod' || normalized === 'production') return 'prod';
    if (normalized === 'qa') return 'qa';
    if (normalized === 'dev' || normalized === 'development') return 'dev';
    return null;
}

function getBaseUrlForEnv(config: AppConfig, env: OberonEnvName): string {
    switch (env) {
        case 'prod':
            return config.API_BASE_URL_PROD;
        case 'qa':
            return config.API_BASE_URL_QA;
        case 'dev':
            return config.API_BASE_URL_DEV;
    }
}

/**
 * Resuelve la URL base de Back_360 a partir de una allowlist estricta (prod, qa, dev).
 * Nunca acepta URLs arbitrarias para evitar riesgos de SSRF.
 */
export function resolveOberonEnvironment(
    config: AppConfig,
    rawEnv?: string
): { env: OberonEnvName | 'default'; apiBaseUrl: string } {
    const trimmed = rawEnv?.trim();
    if (trimmed) {
        const matched = normalizeEnvAlias(trimmed);
        if (!matched) {
            throw new InvalidOberonEnvError(trimmed);
        }
        return {
            env: matched,
            apiBaseUrl: getBaseUrlForEnv(config, matched),
        };
    }

    if (config.DEFAULT_OBERON_ENV) {
        return {
            env: config.DEFAULT_OBERON_ENV,
            apiBaseUrl: getBaseUrlForEnv(config, config.DEFAULT_OBERON_ENV),
        };
    }

    return {
        env: 'default',
        apiBaseUrl: config.API_BASE_URL,
    };
}

/**
 * Valida y carga la configuración de entorno usando Zod (fail-fast).
 */
export function loadEnv(overrides: Record<string, string | undefined> = {}): AppConfig {
    const merged = {
        ...process.env,
        ...overrides,
    };
    const parsed = envSchema.safeParse(merged);
    if (!parsed.success) {
        const issues = parsed.error.issues
            .map((i) => `${i.path.join('.')}: ${i.message}`)
            .join('; ');
        throw new Error(`Configuración de entorno inválida: ${issues}`);
    }
    return parsed.data;
}
