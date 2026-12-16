import { jest } from '@jest/globals';
import axios from 'axios';
import { AuthValidator } from '../../src/http/authValidator.js';

describe('AuthValidator', () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('cachea tokens válidos durante el TTL y evita llamadas repetidas', async () => {
        const getSpy = jest
            .spyOn(axios, 'get')
            .mockResolvedValue({ status: 200, data: { statusCode: 200, data: [] } });

        const validator = new AuthValidator({
            apiBaseUrl: 'https://api.example.com/api',
            cacheTtlMs: 60000,
        });

        expect(await validator.validate('jwt-valid-1')).toBe(true);
        expect(await validator.validate('jwt-valid-1')).toBe(true);
        expect(getSpy).toHaveBeenCalledTimes(1);

        validator.invalidate('jwt-valid-1');
        expect(await validator.validate('jwt-valid-1')).toBe(true);
        expect(getSpy).toHaveBeenCalledTimes(2);
    });

    it('separa la clave de caché y el endpoint objetivo entre QA y Producción', async () => {
        const getSpy = jest
            .spyOn(axios, 'get')
            .mockResolvedValue({ status: 200, data: { statusCode: 200, data: [] } });

        const validator = new AuthValidator({
            apiBaseUrl: 'https://api.oberon360.com/api',
            cacheTtlMs: 60000,
        });

        expect(await validator.validate('same-jwt', 'https://api.oberon360.com/api')).toBe(true);
        expect(await validator.validate('same-jwt', 'https://api-qa.oberon360.com/api')).toBe(true);
        expect(await validator.validate('same-jwt', 'https://api-qa.oberon360.com/api')).toBe(true);

        expect(getSpy).toHaveBeenCalledTimes(2);
        expect(getSpy).toHaveBeenNthCalledWith(
            1,
            'https://api.oberon360.com/api/core/auth/locationsForUser',
            expect.any(Object)
        );
        expect(getSpy).toHaveBeenNthCalledWith(
            2,
            'https://api-qa.oberon360.com/api/core/auth/locationsForUser',
            expect.any(Object)
        );
    });

    it('no cachea tokens inválidos o errores 401', async () => {
        const getSpy = jest
            .spyOn(axios, 'get')
            .mockRejectedValueOnce(new Error('401 Unauthorized'))
            .mockResolvedValueOnce({ status: 200, data: { statusCode: 200, data: [] } });

        const validator = new AuthValidator({
            apiBaseUrl: 'https://api.example.com/api',
            cacheTtlMs: 60000,
        });

        expect(await validator.validate('jwt-flaky')).toBe(false);
        expect(await validator.validate('jwt-flaky')).toBe(true);
        expect(getSpy).toHaveBeenCalledTimes(2);
    });
});
