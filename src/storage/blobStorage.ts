import { BlobSASPermissions, BlobServiceClient } from '@azure/storage-blob';
import { randomUUID } from 'node:crypto';

export interface UploadedBlobResult {
    filename: string;
    blobPath: string;
    url: string;
    expiresAt: string;
}

export interface BlobStorageService {
    isConfigured(): boolean;
    uploadExcelBuffer(buffer: Buffer, filename: string): Promise<UploadedBlobResult>;
}

export interface AzureBlobStorageOptions {
    connectionString?: string;
    containerName?: string;
    sasTtlMinutes?: number;
}

function sanitizeFilename(raw: string): string {
    const cleaned = raw
        .replace(/[^a-zA-Z0-9._-]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');
    return cleaned || 'export.xlsx';
}

/**
 * Servicio stateless para subir libros Excel en memoria a Azure Blob Storage
 * y generar URLs firmadas con SAS de solo lectura y expiración temporal.
 */
export class AzureBlobStorageService implements BlobStorageService {
    private readonly connectionString: string;
    private readonly containerName: string;
    private readonly sasTtlMinutes: number;
    private blobServiceClient: BlobServiceClient | null = null;
    private containerReady = false;

    constructor(options: AzureBlobStorageOptions) {
        this.connectionString = options.connectionString?.trim() || '';
        this.containerName = options.containerName?.trim() || 'mcp-exports';
        this.sasTtlMinutes = options.sasTtlMinutes ?? 60;
    }

    isConfigured(): boolean {
        return Boolean(this.connectionString);
    }

    private getClient(): BlobServiceClient {
        if (!this.connectionString) {
            throw new Error(
                'AZURE_STORAGE_CONNECTION_STRING no está configurada. No es posible exportar archivos Excel a Azure Blob Storage.'
            );
        }
        if (!this.blobServiceClient) {
            this.blobServiceClient = BlobServiceClient.fromConnectionString(this.connectionString);
        }
        return this.blobServiceClient;
    }

    async uploadExcelBuffer(buffer: Buffer, filename: string): Promise<UploadedBlobResult> {
        const client = this.getClient();
        const containerClient = client.getContainerClient(this.containerName);

        if (!this.containerReady) {
            await containerClient.createIfNotExists();
            this.containerReady = true;
        }

        const safeFilename = sanitizeFilename(filename);
        const dateFolder = new Date().toISOString().slice(0, 10);
        const blobPath = `exports/${dateFolder}/${randomUUID()}-${safeFilename}`;
        const blockBlobClient = containerClient.getBlockBlobClient(blobPath);

        await blockBlobClient.uploadData(buffer, {
            blobHTTPHeaders: {
                blobContentType:
                    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                blobContentDisposition: `attachment; filename="${safeFilename}"`,
            },
        });

        const startsOn = new Date(Date.now() - 60 * 1000);
        const expiresOn = new Date(Date.now() + this.sasTtlMinutes * 60 * 1000);

        const url = await blockBlobClient.generateSasUrl({
            permissions: BlobSASPermissions.parse('r'),
            startsOn,
            expiresOn,
        });

        return {
            filename: safeFilename,
            blobPath,
            url,
            expiresAt: expiresOn.toISOString(),
        };
    }
}
