import type { AppConfig } from '../config/env.js';
import type { OberonClient } from '../http/oberonClient.js';

export class WhatsappService {
    constructor(
        private readonly client: OberonClient,
        private readonly config: AppConfig
    ) {}

    async sendMessage(params: {
        message: string;
        to: string[];
        replyMessageId?: string;
        from?: string;
    }) {
        if (!params.replyMessageId) {
            const response = await this.client.post('/core/whatsapp-message/sendWhatsapp', {
                to: params.to,
                message: params.message,
                from: params.from || 'oberon-mcp',
            });

            return {
                success: true,
                source: 'back360-whatsapp-message' as const,
                data: response?.data ?? response,
            };
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.config.HTTP_TIMEOUT_MS);

        try {
            const response = await fetch(this.config.WHA_API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    to: params.to,
                    message: params.message,
                    replyMessageId: params.replyMessageId,
                }),
                signal: controller.signal,
            });

            if (!response.ok) {
                throw new Error(`Error HTTP WhatsApp: ${response.status} ${response.statusText}`);
            }

            const data = await response.json().catch(() => ({}));
            return {
                success: true,
                source: 'wha-external-fallback' as const,
                data,
            };
        } finally {
            clearTimeout(timer);
        }
    }
}
