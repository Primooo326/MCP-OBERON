import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { WhatsappService } from '../../services/whatsapp.service.js';
import { whatsappOutputShape } from '../schemas.js';
import { registerOberonTool } from '../toolHelpers.js';

export function registerWhatsappTools(server: McpServer, service: WhatsappService): void {
    registerOberonTool(
        server,
        {
            name: 'oberon_whatsapp_send',
            title: 'Enviar Mensaje WhatsApp',
            description:
                'Envía un mensaje de texto por WhatsApp a uno o más números celulares a través de Back_360 (/core/whatsapp-message/sendWhatsapp).',
            inputSchema: {
                message: z.string().min(1).describe('Texto del mensaje a enviar.'),
                to: z
                    .array(z.string().min(1))
                    .min(1)
                    .describe('Lista de números celulares con código de país (ej. 573001234567).'),
                replyMessageId: z
                    .string()
                    .optional()
                    .describe('ID opcional de mensaje para citar respuesta (usa servicio externo).'),
                from: z
                    .string()
                    .optional()
                    .describe('Identificador de remitente opcional (por defecto oberon-mcp).'),
            },
            outputSchema: whatsappOutputShape,
            annotations: {
                readOnlyHint: false,
                destructiveHint: false,
                idempotentHint: false,
                openWorldHint: true,
            },
        },
        async (args) => service.sendMessage(args)
    );
}
