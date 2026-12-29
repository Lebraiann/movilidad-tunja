import { describe, expect, it } from 'vitest';
import { busesEnServicio, crearRecorrido, puntoEn, rumboEn, type Coordenada } from './recorrido';

// Una esquina: 0,01° al norte y luego 0,01° al este.
const esquina: [Coordenada, Coordenada, Coordenada] = [
  [-73.36, 5.53],
  [-73.36, 5.54],
  [-73.35, 5.54],
];

describe('recorrido', () => {
  const recorrido = crearRecorrido(esquina);

  it('mide el largo en metros', () => {
    expect(recorrido.largo).toBeGreaterThan(2200);
    expect(recorrido.largo).toBeLessThan(2230);
  });

  it('interpola y se mantiene dentro de los extremos', () => {
    expect(puntoEn(recorrido, 1113.2 / 2)[1]).toBeCloseTo(5.535, 4);
    expect(puntoEn(recorrido, -50)).toEqual(esquina[0]);
    expect(puntoEn(recorrido, 1e9)).toEqual(esquina[2]);
  });

  it('calcula el rumbo desde el norte', () => {
    expect(rumboEn(recorrido, 500)).toBeCloseTo(0, 5);
    expect(rumboEn(recorrido, 1700)).toBeCloseTo(Math.PI / 2, 5);
  });

  it('tolera vértices repetidos', () => {
    const repetido = crearRecorrido([esquina[0], esquina[0], esquina[1]]);
    expect(puntoEn(repetido, 0)).toEqual(esquina[0]);
  });
});

it('busesEnServicio nunca baja de uno', () => {
  expect(busesEnServicio(45, 5)).toBe(9);
  expect(busesEnServicio(10, 60)).toBe(1);
});
