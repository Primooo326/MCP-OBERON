import crypto from 'node:crypto';

const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

export function deriveSecretKey(rawSecret: string): Buffer {
    return crypto.createHash('sha256').update(rawSecret, 'utf8').digest();
}

/**
 * Cifra y autentica un payload JSON usando AES-256-GCM con formato `<prefix>_<base64url>`.
 * Permite tokens OAuth 2.1 y clientes dinámicos 100% stateless en Azure Container Apps.
 */
export function sealPayload<T>(prefix: string, payload: T, key: Buffer): string {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv, {
        authTagLength: AUTH_TAG_LENGTH,
    });
    const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const combined = Buffer.concat([iv, authTag, encrypted]);
    return `${prefix}_${combined.toString('base64url')}`;
}

/**
 * Verifica prefijo, authTag y descifra un token sellado con `sealPayload`.
 * Devuelve `null` ante cualquier manipulación, clave distinta o formato inválido.
 */
export function unsealPayload<T>(prefix: string, token: string, key: Buffer): T | null {
    const expectedStart = `${prefix}_`;
    if (typeof token !== 'string' || !token.startsWith(expectedStart)) {
        return null;
    }

    try {
        const raw = Buffer.from(token.slice(expectedStart.length), 'base64url');
        if (raw.length <= IV_LENGTH + AUTH_TAG_LENGTH) {
            return null;
        }
        const iv = raw.subarray(0, IV_LENGTH);
        const authTag = raw.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
        const ciphertext = raw.subarray(IV_LENGTH + AUTH_TAG_LENGTH);

        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, {
            authTagLength: AUTH_TAG_LENGTH,
        });
        decipher.setAuthTag(authTag);
        const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
        return JSON.parse(decrypted.toString('utf8')) as T;
    } catch {
        return null;
    }
}
