import { z } from 'zod';

export const repositoryIdShape = {
    repositoryId: z
        .string()
        .optional()
        .describe(
            'ID opcional del repositorio multi-tenant (sobreescribe el header x-repository-id si se especifica).'
        ),
};

export const paginationInputShape = {
    cantidad: z
        .number()
        .int()
        .min(1)
        .max(200)
        .optional()
        .default(10)
        .describe('Cantidad máxima de registros a retornar (por defecto 10).'),
    pagina: z
        .number()
        .int()
        .min(1)
        .optional()
        .default(1)
        .describe('Número de página (1-based, por defecto 1).'),
    orden: z
        .enum(['ASC', 'DESC'])
        .optional()
        .default('ASC')
        .describe('Ordenamiento de resultados (ASC o DESC).'),
};

export const listOutputShape = {
    type: z.literal('list'),
    data: z.array(z.any()),
    count: z.number().int().nonnegative(),
    meta: z.record(z.string(), z.any()),
};

export const detailOutputShape = {
    type: z.literal('detail'),
    data: z.any().nullable(),
    meta: z.record(z.string(), z.any()),
};

export const mutationOutputShape = {
    type: z.enum(['create', 'update']),
    success: z.boolean(),
    data: z.any().nullable(),
    message: z.string(),
};

export const telemetryOutputShape = {
    success: z.boolean(),
    found: z.boolean(),
    source: z.string(),
    placa: z.string(),
    data: z.any().nullable(),
    message: z.string().optional(),
};

export const whatsappOutputShape = {
    success: z.boolean(),
    source: z.string(),
    data: z.any().nullable(),
};

export const projectContextOutputShape = {
    type: z.literal('project_context'),
    data: z.record(z.string(), z.any()),
    meta: z.record(z.string(), z.any()),
};
