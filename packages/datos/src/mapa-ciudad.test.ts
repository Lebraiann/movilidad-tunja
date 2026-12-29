import { expect, it } from 'vitest';
import { crucesDe, grafoDe, unirAnillo, type Via } from './mapa-ciudad.ts';

const via = (name: string, nodes: number[], tags: Record<string, string> = {}): Via => ({
  nodes,
  geometry: nodes.map((id) => ({ lat: 5.5 + id * 0.001, lon: -73.3 })),
  tags: { name, highway: 'residential', ...tags },
});

it('crucesDe nombra la esquina de dos calles', () => {
  const vias = [via('Carrera 10', [1, 2]), via('Calle 19', [2, 3]), via('Panadería', [2, 4])];
  expect(crucesDe(vias)).toEqual([['Calle 19 con Carrera 10', 'cruce', -73.3, 5.502]]);
});

it('unirAnillo ordena y voltea los tramos', () => {
  const anillo = unirAnillo([
    [
      [0, 0],
      [0, 1],
    ],
    [
      [0, 0],
      [1, 1],
    ],
    [
      [0, 1],
      [1, 1],
    ],
  ]);
  expect(anillo).toEqual([
    [0, 0],
    [0, 1],
    [1, 1],
    [0, 0],
  ]);
  expect(() =>
    unirAnillo([
      [
        [0, 0],
        [0, 1],
      ],
      [
        [5, 5],
        [6, 6],
      ],
    ]),
  ).toThrow('huecos');
});

it('grafoDe descarta islas y vías privadas, y respeta el sentido', () => {
  const grafo = grafoDe([
    via('A', [1, 2, 3]),
    via('B', [3, 4], { oneway: '-1' }),
    via('Isla', [8, 9]),
    via('Privada', [1, 5], { access: 'private' }),
  ]);
  expect(grafo.vias).toEqual([
    { nodos: [0, 1, 2], sentido: 0 },
    { nodos: [3, 2], sentido: 1 },
  ]);
});
