import { describe, expect, it } from 'vitest';
import { elegirOpcion } from './elegir.ts';
import { construirRed, normalizar } from './red-vial.ts';
import { seguirCalles } from './seguir-calles.ts';

/**
 * Cuadrícula de prueba, con unos 111 m entre nodos vecinos:
 *   1 --Calle A-- 2 --Calle A-- 3
 *   |             |             |
 * Carrera 1    Carrera 2     Carrera 3
 *   |             |             |
 *   4 --Calle B-- 5 --Calle B-- 6
 */
const punto = (id: number) => ({
  lat: id <= 3 ? 5.501 : 5.5,
  lon: -73.3 + ((id - 1) % 3) * 0.001,
});
const via = (name: string, nodes: number[], extra: Record<string, string> = {}) => ({
  nodes,
  geometry: nodes.map(punto),
  tags: { name, ...extra },
});
const VIAS = [
  via('Calle A', [1, 2, 3]),
  via('Calle B', [4, 5, 6]),
  via('Carrera 1', [1, 4]),
  via('Carrera 2', [2, 5]),
  via('Carrera 3', [3, 6]),
];
const red = construirRed({ elements: VIAS });
const nodos = (coordenadas: [number, number][]) =>
  coordenadas.map(([lon, lat]) =>
    [1, 2, 3, 4, 5, 6].find((id) => {
      const p = punto(id);
      return Math.abs(p.lat - lat) < 1e-9 && Math.abs(p.lon - lon) < 1e-9;
    }),
  );

describe('seguirCalles', () => {
  it('pasa por las calles en el orden pedido, aunque haya un camino más corto', () => {
    const t = seguirCalles(red, ['Carrera 1', 'Calle B', 'Carrera 3', 'Calle A'], {}, {}, 1000);
    expect(nodos(t.coordenadas)).toEqual([1, 4, 5, 6, 3, 2]);
    expect(t.recorridos.map((r) => r.nombre)).toEqual([
      'Carrera 1',
      'Calle B',
      'Carrera 3',
      'Calle A',
    ]);
    expect(t.cobertura).toBe(1);
  });

  it('declara lo que no existe en el mapa en vez de inventarlo', () => {
    const t = seguirCalles(red, ['Carrera 1', 'Calle Fantasma', 'Calle B'], {}, {}, 1000);
    expect(t.sinUbicar).toEqual(['Calle Fantasma']);
  });

  it('respeta el sentido de las vías', () => {
    const contraria = construirRed({
      elements: VIAS.map((v) =>
        v.tags.name === 'Carrera 1' ? via('Carrera 1', [4, 1], { oneway: 'yes' }) : v,
      ),
    });
    const t = seguirCalles(contraria, ['Carrera 1', 'Calle A'], {}, {}, 1000);
    expect(nodos(t.coordenadas).slice(0, 2)).toEqual([4, 1]);
  });

  it('usa equivalencias de nombre', () => {
    const t = seguirCalles(red, ['Viaducto', 'Calle A'], {}, { viaducto: ['Carrera 2'] }, 1000);
    expect(t.recorridos[0]?.nombre).toBe('Viaducto');
  });
});

it('normalizar ignora tildes, aclaraciones y sentido de marcha', () => {
  expect(normalizar('Avenida Circunvalar (BTS) al sur')).toBe('avenida circunvalar');
  expect(normalizar('Despacho Barrio Asís')).toBe('barrio asis');
});

describe('elegirOpcion', () => {
  it('prefiere pasar por más calles, dentro de la longitud oficial', () => {
    const buena = { desviacionPct: 9, cobertura: 0.95 };
    const { opcion, aceptada } = elegirOpcion([
      { desviacionPct: 1, cobertura: 0.8 },
      buena,
      { desviacionPct: 40, cobertura: 1 },
    ]);
    expect(opcion).toBe(buena);
    expect(aceptada).toBe(true);
  });

  it('no acepta trazados demasiado largos ni con muchas calles omitidas', () => {
    expect(elegirOpcion([{ desviacionPct: 30, cobertura: 1 }]).aceptada).toBe(false);
    expect(elegirOpcion([{ desviacionPct: 2, cobertura: 0.5 }]).aceptada).toBe(false);
  });
});
