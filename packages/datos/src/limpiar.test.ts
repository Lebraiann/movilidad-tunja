import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { ARCHIVO_AVISOS, ARCHIVO_CRUDO, ARCHIVO_LIMPIO } from './archivos.ts';
import { filasCrudasSchema } from './esquema.ts';
import { limpiarRutas } from './limpiar.ts';
import { normalizarPunto, separarPuntos } from './puntos.ts';

const leer = async (archivo: URL) => JSON.parse(await readFile(archivo, 'utf8'));
const crudas = await leer(ARCHIVO_CRUDO);
const filas = filasCrudasSchema.parse(crudas);

describe('separarPuntos', () => {
  it.each([
    ['ciudad jardin- San Fransisco-  muisca', ['ciudad jardin', 'San Fransisco', 'muisca']],
    ['Runta — Nieves -- Reten -retorno', ['Runta', 'Nieves', 'Reten', 'retorno']],
    ['Terminal de\nTransporte - Pirgua', ['Terminal de Transporte', 'Pirgua']],
    ['Límite (El Lago - Res. 2292) - Estadio', ['Límite (El Lago - Res. 2292)', 'Estadio']],
  ])('%j', (texto, esperado) => {
    expect(separarPuntos(texto)).toEqual(esperado);
  });
});

describe('normalizarPunto', () => {
  it('corrige erratas conocidas', () => {
    expect(normalizarPunto('grin gills')).toEqual({ nombre: 'Green Hills', reconocido: true });
  });

  it('conserva y marca lo que no reconoce', () => {
    expect(normalizarPunto('constructor')).toEqual({ nombre: 'constructor', reconocido: false });
  });
});

describe('limpiarRutas', () => {
  const { rutas, avisos } = limpiarRutas(filas);
  const ruta = (codigo: string) => rutas.find((r) => r.codigo === codigo);

  it('une ida y vuelta en 26 rutas', () => {
    expect(filas).toHaveLength(52);
    expect(rutas).toHaveLength(26);
  });

  it('convierte horas y números', () => {
    expect(ruta('R1')?.lunesASabado).toEqual({
      inicio: '05:30',
      fin: '21:54',
      frecuenciaMin: 5,
      tiempoADestinoMin: 45,
      tiempoTotalMin: 89,
    });
  });

  it('deja en null las rutas sin servicio dominical', () => {
    const sinDominical = rutas.filter((r) => !r.domingosYFestivos).map((r) => r.codigo);
    expect(sinDominical).toEqual(['R8AT', 'R10', 'R17']);
  });

  it('avisa en vez de adivinar cuando un punto es ambiguo', () => {
    expect(avisos.filter((a) => a.tipo === 'punto-desconocido')).toEqual([
      { ruta: 'R12', tipo: 'punto-desconocido', detalle: 'VUELTA: "Muiscas Runta"' },
    ]);
  });

  it('falla si falta un sentido o si la operación difiere', () => {
    expect(() => limpiarRutas(filas.slice(1))).toThrow('R1: se esperaba');
    const alteradas = filas.map((f, i) => (i === 0 ? { ...f, distancia_en_km: 1 } : f));
    expect(() => limpiarRutas(alteradas)).toThrow('R1: la operación');
  });

  it('coincide con los archivos generados', async () => {
    expect(await leer(ARCHIVO_LIMPIO)).toEqual(rutas);
    expect(await leer(ARCHIVO_AVISOS)).toEqual(avisos);
  });
});

it('el esquema rechaza columnas nuevas', () => {
  expect(filasCrudasSchema.safeParse([{ ...crudas[0], nueva: 'x' }]).success).toBe(false);
});
