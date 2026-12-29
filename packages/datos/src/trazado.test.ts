import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { ARCHIVO_LIMPIO, ARCHIVO_PUNTOS, ARCHIVO_TRAZADOS } from './archivos.ts';
import type { Ruta } from './limpiar.ts';
import { desviacionPct, puntosSchema, urlOsrm } from './trazado.ts';

const leer = async (archivo: URL) => JSON.parse(await readFile(archivo, 'utf8'));

it('urlOsrm envía longitud primero y el rumbo solo donde existe', () => {
  const url = urlOsrm('https://osrm.test', [
    { nombre: 'A', lat: 5.57, lon: -73.33, origen: 'osm' },
    { nombre: 'B', lat: 5.53, lon: -73.34, rumbo: 205, origen: 'osm' },
  ]);
  expect(url).toContain('/driving/-73.33,5.57;-73.34,5.53?');
  expect(url).toContain('bearings=;205,50');
});

it('desviacionPct compara contra la distancia oficial', () => {
  expect(desviacionPct(11, 10)).toBe(10);
  expect(desviacionPct(9.5, 10)).toBe(-5);
});

it('el esquema rechaza latitud y longitud invertidas', () => {
  const invertido = { nombre: 'A', lat: -73.33, lon: 5.57, origen: 'osm' };
  const recorrido = { codigo: 'R1', sentido: 'ida', puntos: [invertido, invertido] };
  expect(puntosSchema.safeParse([recorrido]).success).toBe(false);
});

describe('archivos de trazado', async () => {
  const rutas: Ruta[] = await leer(ARCHIVO_LIMPIO);
  const recorridos = puntosSchema.parse(await leer(ARCHIVO_PUNTOS));
  const { features } = await leer(ARCHIVO_TRAZADOS);

  it.each(recorridos)('$codigo $sentido respeta los puntos de la fuente', (recorrido) => {
    const ruta = rutas.find((r) => r.codigo === recorrido.codigo);
    const propios = recorrido.puntos.filter((p) => p.origen !== 'supuesto').map((p) => p.nombre);
    expect(propios).toEqual(ruta?.[recorrido.sentido].puntos);
  });

  it('hay un trazado por cada recorrido', () => {
    const clave = (r: { codigo: string; sentido: string }) => `${r.codigo} ${r.sentido}`;
    expect(
      features.map((f: { properties: { codigo: string; sentido: string } }) => clave(f.properties)),
    ).toEqual(recorridos.map(clave));
  });
});
