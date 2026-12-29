import { afterAll, beforeAll, expect, it } from 'vitest';
import { Cliente, levantar, type Servidor } from './servidor.ts';

const CLAVE_PROXY = 'clave-de-prueba-compartida-con-la-web';

let servidor: Servidor;
beforeAll(async () => {
  servidor = await levantar({ CLAVE_PROXY });
}, 180_000);
afterAll(() => servidor?.app.close());

const pedir = (ruta: string, encabezados = {}) =>
  new Cliente(servidor.url).pedir('GET', ruta, undefined, encabezados);

it('solo atiende a la web; el estado queda abierto para la plataforma', async () => {
  expect((await pedir('/salud')).estado).toBe(200);
  expect((await pedir('/reportes')).estado).toBe(403);
  expect((await pedir('/reportes', { 'X-Clave-Proxy': 'otra' })).estado).toBe(403);
  expect((await pedir('/docs')).estado).toBe(403);
  expect((await pedir('/tiempo-real?EIO=4&transport=polling')).estado).toBe(403);
  expect((await pedir('/reportes', { 'X-Clave-Proxy': CLAVE_PROXY })).estado).toBe(200);
});

it('limita por la IP que indica la web e ignora X-Forwarded-For', async () => {
  const web = { 'X-Clave-Proxy': CLAVE_PROXY, 'X-Ip-Cliente': '203.0.113.7' };
  let ultimo = 200;
  for (let i = 0; i < 160 && ultimo !== 429; i++)
    ultimo = (await pedir('/reportes', { ...web, 'X-Forwarded-For': `9.9.9.${i}` })).estado;
  expect(ultimo).toBe(429);
  expect((await pedir('/reportes', { ...web, 'X-Ip-Cliente': '203.0.113.8' })).estado).toBe(200);
});
