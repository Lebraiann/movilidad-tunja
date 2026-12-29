import { expect, it } from 'vitest';
import { leerConfig } from '../src/config.ts';

it('en producción no arranca con valores de demostración', () => {
  expect(() => leerConfig({ NODE_ENV: 'production' })).toThrow('JWT_SECRETO');
});

it('en producción exige TLS con la base, salvo que se desactive a propósito', () => {
  const valor = 'x'.repeat(32);
  const produccion = (url: string) =>
    leerConfig({
      NODE_ENV: 'production',
      PORT: '8080',
      ORIGENES: 'https://ejemplo.co',
      CLAVE_PROXY: valor,
      DATABASE_URL: url,
      DATABASE_CA: 'uno\\ndos',
      REDIS_URL: 'redis://redis',
      JWT_SECRETO: valor,
      RESEND_API_KEY: valor,
      CORREO_REMITENTE: 'no-responder@ejemplo.co',
      TURNSTILE_SECRETO: valor,
    });
  expect(produccion('postgres://base')).toMatchObject({
    demo: false,
    puerto: 8080,
    baseTls: true,
    baseCa: 'uno\ndos',
  });
  expect(produccion('postgres://base?sslmode=disable').baseTls).toBe(false);
});

it('rechaza un secreto corto', () => {
  expect(() => leerConfig({ JWT_SECRETO: 'corto' })).toThrow();
});
