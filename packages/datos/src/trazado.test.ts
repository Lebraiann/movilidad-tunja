import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import {
  ARCHIVO_AJUSTES,
  ARCHIVO_BORRADORES,
  ARCHIVO_LIMPIO,
  ARCHIVO_LUGARES,
  ARCHIVO_PENDIENTES,
  ARCHIVO_TRAZADOS,
} from './archivos.ts';
import type { Ruta } from './limpiar.ts';
import {
  ajustesSchema,
  desviacionPct,
  lugaresSchema,
  motivosDeRevision,
  urlOsrm,
  type Lugar,
} from './trazado.ts';

const leer = async (archivo: URL) => JSON.parse(await readFile(archivo, 'utf8'));

describe('urlOsrm', () => {
  const norte: Lugar = { lat: 5.57, lon: -73.33, origen: 'osm' };
  const avenida: Lugar = { lat: 5.55, lon: -73.34, rumboSur: 205, origen: 'osm' };
  const sur: Lugar = { lat: 5.53, lon: -73.35, origen: 'osm' };

  it('envía longitud primero', () => {
    expect(urlOsrm('https://osrm.test', [norte, sur])).toContain('/-73.33,5.57;-73.35,5.53?');
  });

  it('elige la calzada según el sentido del viaje', () => {
    expect(urlOsrm('', [norte, avenida, sur])).toContain('bearings=;205,50;');
    expect(urlOsrm('', [sur, avenida, norte])).toContain('bearings=;25,50;');
  });
});

it('desviacionPct compara contra la distancia oficial', () => {
  expect(desviacionPct(11, 10)).toBe(10);
  expect(desviacionPct(9.5, 10)).toBe(-5);
});

it('motivosDeRevision acepta lo razonable y explica lo dudoso', () => {
  const bueno = { desviacion: -10, circunvalarKm: 1, lejosDeVia: [] };
  expect(motivosDeRevision(bueno)).toEqual([]);
  expect(motivosDeRevision({ desviacion: 12, circunvalarKm: 2.2, lejosDeVia: ['A'] })).toEqual([
    'lejos de una vía: A',
    'distancia +12 % frente a la oficial',
    'usa 2.2 km de la Avenida Circunvalar',
  ]);
});

it('el esquema rechaza latitud y longitud invertidas', () => {
  const invertido = { lat: -73.33, lon: 5.57, origen: 'osm' };
  expect(lugaresSchema.safeParse({ A: invertido }).success).toBe(false);
});

describe('archivos de trazado', async () => {
  const rutas: Ruta[] = await leer(ARCHIVO_LIMPIO);
  const lugares = lugaresSchema.parse(await leer(ARCHIVO_LUGARES));
  const ajustes = ajustesSchema.parse(await leer(ARCHIVO_AJUSTES));
  const pendientes: { codigo: string }[] = await leer(ARCHIVO_PENDIENTES);
  const codigos = async (archivo: URL): Promise<string[]> =>
    (await leer(archivo)).features.map(
      (f: { properties: { codigo: string } }) => f.properties.codigo,
    );

  it('los ajustes conservan los puntos de la fuente y usan lugares conocidos', () => {
    for (const [codigo, ajuste] of Object.entries(ajustes)) {
      const ruta = rutas.find((r) => r.codigo === codigo);
      expect(ajuste.ida).toEqual(expect.arrayContaining(ruta?.ida.puntos ?? ['ruta inexistente']));
      for (const nombre of [...ajuste.ida, ...ajuste.vuelta])
        expect(lugares).toHaveProperty([nombre]);
    }
  });

  it('cada ruta está estimada o pendiente, nunca ambas', async () => {
    const estimadas = new Set(await codigos(ARCHIVO_TRAZADOS));
    const porRevisar = pendientes.map((p) => p.codigo);
    expect([...estimadas, ...porRevisar].sort()).toEqual(rutas.map((r) => r.codigo).sort());
    expect(porRevisar).toEqual(expect.arrayContaining(await codigos(ARCHIVO_BORRADORES)));
  });
});
