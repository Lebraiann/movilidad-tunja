import { expect, it } from 'vitest';
import { leerConfig } from '../src/config.ts';

it('en producción no arranca con valores de demostración', () => {
  expect(() => leerConfig({ NODE_ENV: 'production' })).toThrow('JWT_SECRETO');
});

it('rechaza un secreto corto', () => {
  expect(() => leerConfig({ JWT_SECRETO: 'corto' })).toThrow();
});
