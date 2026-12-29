import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import {
  ARCHIVO_DECRETO,
  ARCHIVO_LUGARES,
  ARCHIVO_REVISION,
  ARCHIVO_TRAZADOS,
} from './archivos.ts';
import { decretoSchema, lugaresSchema } from './decreto.ts';
import { MAX_DESVIACION_PCT, MIN_COBERTURA } from './elegir.ts';

const leer = async (archivo: URL) => JSON.parse(await readFile(archivo, 'utf8'));
const { rutas } = decretoSchema.parse(await leer(ARCHIVO_DECRETO));

it('trae las rutas R1 a R26, sin repetir', () => {
  expect(rutas.map((r) => r.codigo)).toEqual(Array.from({ length: 26 }, (_, i) => `R${i + 1}`));
});

it('la flota alcanza para la frecuencia y el tiempo de recorrido', () => {
  // Buses necesarios = tiempo de recorrido / frecuencia. Detecta cifras mal transcritas.
  for (const { codigo, recorridoMin, frecuenciaMin, flota } of rutas) {
    const necesarios = (recorridoMin[0] + recorridoMin[1]) / (frecuenciaMin[0] + frecuenciaMin[1]);
    expect(necesarios, codigo).toBeGreaterThan(flota[0] * 0.6);
    expect(necesarios, codigo).toBeLessThan(flota[1] + 1);
  }
});

it('no quedan restos del OCR en los nombres', () => {
  for (const nombre of rutas.flatMap((r) => [...r.ida, ...r.vuelta]))
    expect(nombre).toMatch(/^[A-ZÁÉÍÓÚ][\p{L}\d .,()-]+$/u);
});

it('los lugares están dentro de la zona y no invierten latitud y longitud', async () => {
  lugaresSchema.parse(await leer(ARCHIVO_LUGARES));
  const invertido = { lat: -73.33, lon: 5.57, origen: 'osm' };
  expect(lugaresSchema.safeParse({ a: invertido }).success).toBe(false);
});

it('solo se aceptan trazados que respetan la longitud y las calles del decreto', async () => {
  const revision = await leer(ARCHIVO_REVISION);
  expect(revision).toHaveLength(26);
  for (const r of revision.filter((x: { aceptada: boolean }) => x.aceptada)) {
    expect(Math.abs(r.desviacionPct), r.codigo).toBeLessThanOrEqual(MAX_DESVIACION_PCT);
    expect(r.coberturaPct, r.codigo).toBeGreaterThanOrEqual(MIN_COBERTURA * 100);
  }
  const { features } = await leer(ARCHIVO_TRAZADOS);
  expect(features).toHaveLength(52);
});
