import axios, { type AxiosInstance, type AxiosRequestConfig } from 'axios';
import { normalizeAxiosError, OberonApiError } from './errors.js';

export interface OberonClientOptions {
    baseURL: string;
    token: string;
    repositoryId?: string;
    timeoutMs?: number;
}

export interface RequestOptions {
    params?: Record<string, unknown>;
    repositoryId?: string;
    headers?: Record<string, string>;
}

export interface OberonClient {
    get<T = any>(url: string, options?: RequestOptions): Promise<T>;
    post<T = any>(url: string, data?: unknown, options?: RequestOptions): Promise<T>;
    put<T = any>(url: string, data?: unknown, options?: RequestOptions): Promise<T>;
    delete<T = any>(url: string, options?: RequestOptions): Promise<T>;
}

const RETRYABLE_STATUS_CODES = new Set([502, 503, 504]);

function isRetryableError(err: unknown): boolean {
    if (!axios.isAxiosError(err)) return false;
    if (!err.response) return true; // Network timeout / connection reset
    return RETRYABLE_STATUS_CODES.has(err.response.status);
}

async function delay(ms: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Cliente HTTP tipado hacia Back_360 con Authorization Bearer, x-repository-id multi-tenant,
 * timeout explícito, 1 reintento en GET transitorios y normalización segura de errores.
 */
export function createOberonClient(options: OberonClientOptions): OberonClient {
    const defaultHeaders: Record<string, string> = {
        Authorization: `Bearer ${options.token}`,
        'Content-Type': 'application/json',
    };

    if (options.repositoryId) {
        defaultHeaders['x-repository-id'] = options.repositoryId;
    }

    const instance: AxiosInstance = axios.create({
        baseURL: options.baseURL.replace(/\/+$/, ''),
        timeout: options.timeoutMs ?? 15000,
        headers: defaultHeaders,
    });

    const buildConfig = (reqOpts?: RequestOptions): AxiosRequestConfig => {
        const headers: Record<string, string> = { ...(reqOpts?.headers ?? {}) };
        if (reqOpts?.repositoryId) {
            headers['x-repository-id'] = reqOpts.repositoryId;
        }
        return {
            params: reqOpts?.params,
            headers,
        };
    };

    return {
        async get<T = any>(url: string, reqOpts?: RequestOptions): Promise<T> {
            const cfg = buildConfig(reqOpts);
            try {
                const res = await instance.get<T>(url, cfg);
                return res.data;
            } catch (firstErr) {
                if (isRetryableError(firstErr)) {
                    await delay(300);
                    try {
                        const retryRes = await instance.get<T>(url, cfg);
                        return retryRes.data;
                    } catch (retryErr) {
                        throw normalizeAxiosError(retryErr, url, 'GET');
                    }
                }
                throw normalizeAxiosError(firstErr, url, 'GET');
            }
        },

        async post<T = any>(url: string, data?: unknown, reqOpts?: RequestOptions): Promise<T> {
            try {
                const res = await instance.post<T>(url, data, buildConfig(reqOpts));
                return res.data;
            } catch (err) {
                throw normalizeAxiosError(err, url, 'POST');
            }
        },

        async put<T = any>(url: string, data?: unknown, reqOpts?: RequestOptions): Promise<T> {
            try {
                const res = await instance.put<T>(url, data, buildConfig(reqOpts));
                return res.data;
            } catch (err) {
                throw normalizeAxiosError(err, url, 'PUT');
            }
        },

        async delete<T = any>(url: string, reqOpts?: RequestOptions): Promise<T> {
            try {
                const res = await instance.delete<T>(url, buildConfig(reqOpts));
                return res.data;
            } catch (err) {
                throw normalizeAxiosError(err, url, 'DELETE');
            }
        },
    };
}

export { OberonApiError };
