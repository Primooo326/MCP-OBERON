import axios, { type AxiosError } from 'axios';

/**
 * Error normalizado para llamadas hacia Back_360 u otros servicios HTTP sin exponer secretos.
 */
export class OberonApiError extends Error {
    public readonly statusCode: number;
    public readonly method: string;
    public readonly endpoint: string;
    public readonly apiMessage: string;
    public readonly details?: unknown;

    constructor(params: {
        statusCode: number;
        method: string;
        endpoint: string;
        apiMessage: string;
        details?: unknown;
    }) {
        super(params.apiMessage);
        this.name = 'OberonApiError';
        this.statusCode = params.statusCode;
        this.method = params.method;
        this.endpoint = params.endpoint;
        this.apiMessage = params.apiMessage;
        this.details = params.details;
    }

    toSafeObject(): Record<string, unknown> {
        return {
            statusCode: this.statusCode,
            method: this.method,
            endpoint: this.endpoint,
            message: this.apiMessage,
            ...(this.details !== undefined ? { details: this.details } : {}),
        };
    }
}

export function normalizeAxiosError(
    error: unknown,
    endpoint: string,
    method: string
): OberonApiError {
    if (error instanceof OberonApiError) {
        return error;
    }

    if (axios.isAxiosError(error)) {
        const axiosErr = error as AxiosError<{ message?: string | string[]; error?: string }>;
        const statusCode = axiosErr.response?.status ?? 502;
        const rawMsg = axiosErr.response?.data?.message;
        const extractedMsg = Array.isArray(rawMsg)
            ? rawMsg.join(', ')
            : rawMsg || axiosErr.response?.data?.error || axiosErr.message || 'Error HTTP desconocido';

        return new OberonApiError({
            statusCode,
            method: method.toUpperCase(),
            endpoint,
            apiMessage: extractedMsg,
            details: axiosErr.code ? { code: axiosErr.code } : undefined,
        });
    }

    const message = error instanceof Error ? error.message : String(error);
    return new OberonApiError({
        statusCode: 500,
        method: method.toUpperCase(),
        endpoint,
        apiMessage: message,
    });
}
