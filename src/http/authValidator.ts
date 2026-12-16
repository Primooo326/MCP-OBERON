import axios from 'axios';
import { createHash } from 'node:crypto';
import { getLogger } from '../observability/logger.js';

interface CacheEntry {
    valid: boolean;
    expiresAt: number;
}

export interface AuthValidatorOptions {
    apiBaseUrl: string;
    cacheTtlMs?: number;
    timeoutMs?: number;
    maxEntries?: number;
}

/**
 * Valida tokens JWT contra /core/auth/locationsForUser de Back_360 con caché TTL en memoria.
 * Separa la clave de caché por (targetBaseUrl, token) para evitar colisiones entre QA y Prod.
 * Nunca cachea tokens inválidos ni errores de autenticación.
 */
export class AuthValidator {
    private readonly apiBaseUrl: string;
    private readonly cacheTtlMs: number;
    private readonly timeoutMs: number;
    private readonly maxEntries: number;
    private readonly cache = new Map<string, CacheEntry>();

    constructor(options: AuthValidatorOptions) {
        this.apiBaseUrl = options.apiBaseUrl.replace(/\/+$/, '');
        this.cacheTtlMs = options.cacheTtlMs ?? 60000;
        this.timeoutMs = options.timeoutMs ?? 15000;
        this.maxEntries = options.maxEntries ?? 1000;
    }

    private resolveBaseUrl(apiBaseUrlOverride?: string): string {
        return (apiBaseUrlOverride || this.apiBaseUrl).replace(/\/+$/, '');
    }

    private hashToken(token: string, targetBaseUrl: string): string {
        return createHash('sha256').update(`${targetBaseUrl}:${token}`).digest('hex');
    }

    async validate(token: string, apiBaseUrlOverride?: string): Promise<boolean> {
        if (!token || !token.trim()) {
            return false;
        }

        const targetBaseUrl = this.resolveBaseUrl(apiBaseUrlOverride);
        const key = this.hashToken(token, targetBaseUrl);
        const now = Date.now();

        if (this.cacheTtlMs > 0) {
            const cached = this.cache.get(key);
            if (cached && cached.expiresAt > now) {
                return cached.valid;
            }
            if (cached) {
                this.cache.delete(key);
            }
        }

        try {
            const response = await axios.get(`${targetBaseUrl}/core/auth/locationsForUser`, {
                timeout: this.timeoutMs,
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            const isValid =
                response.status === 200 &&
                (response.data?.statusCode === 200 ||
                    response.data?.success === true ||
                    Array.isArray(response.data?.data));

            if (isValid && this.cacheTtlMs > 0) {
                if (this.cache.size >= this.maxEntries) {
                    const oldestKey = this.cache.keys().next().value;
                    if (oldestKey) {
                        this.cache.delete(oldestKey);
                    }
                }
                this.cache.set(key, {
                    valid: true,
                    expiresAt: now + this.cacheTtlMs,
                });
            }

            return isValid;
        } catch (err) {
            getLogger().warn(
                {
                    event: 'auth_validation_failed',
                    targetBaseUrl,
                    status: axios.isAxiosError(err) ? err.response?.status : undefined,
                },
                'Validación de token rechazada por Back_360'
            );
            this.cache.delete(key);
            return false;
        }
    }

    invalidate(token: string, apiBaseUrlOverride?: string): void {
        if (!token) return;
        const targetBaseUrl = this.resolveBaseUrl(apiBaseUrlOverride);
        this.cache.delete(this.hashToken(token, targetBaseUrl));
    }

    clear(): void {
        this.cache.clear();
    }
}
