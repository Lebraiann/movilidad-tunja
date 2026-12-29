import { ubicacionCifradaSchema } from '@movilidad/shared';
import { expect, it } from 'vitest';
import { cifrar, crearLlave, descifrar } from './cifrado';

const posicion = { lat: 5.5324212345, lon: -73.3616012345, precision: 12.345, hora: 1767225600000 };

it('solo se lee con la llave correcta, y cabe en lo que acepta la API', async () => {
  const llave = crearLlave();
  const cifrado = await cifrar(posicion, llave);
  expect(ubicacionCifradaSchema.safeParse({ cifrado }).success).toBe(true);
  expect(await descifrar(cifrado, llave)).toEqual(posicion);
  await expect(descifrar(cifrado, crearLlave())).rejects.toThrow();
});

it('no repite el resultado para la misma posición', async () => {
  const llave = crearLlave();
  expect(await cifrar(posicion, llave)).not.toBe(await cifrar(posicion, llave));
});
