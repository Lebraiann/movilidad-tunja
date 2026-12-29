import { expect, it } from 'vitest';
import { buscarSitios, interpretar, prepararSitios } from './buscar';

const sitios = prepararSitios([
  ['Calle 19 con Carrera 10', 'cruce', -73.361, 5.533],
  ['Calle 10 con Carrera 19', 'cruce', -73.37, 5.52],
  ['Calle 19 con Carrera 1', 'cruce', -73.35, 5.53],
  ['Barrio Las Nieves', 'barrio', -73.359, 5.538],
  ['Hospital San Rafael', 'lugar', -73.361, 5.54],
]);
const nombres = (texto: string) => buscarSitios(sitios, texto).map((s) => s.nombre);

it.each([
  ['Cra 10 # 19-35', 'carrera 10 calle 19'],
  ['CL. 19 No. 10 - 20', 'calle 19 carrera 10'],
  ['calle 5 a con kr 3', 'calle 5a carrera 3'],
])('interpretar %s', (texto, esperado) => {
  expect(interpretar(texto)).toBe(esperado);
});

it.each(['cra 10 # 19-35', 'calle 19 con carrera 10', 'Carrera 10 calle 19'])(
  'encuentra la esquina exacta: %s',
  (texto) => expect(nombres(texto)).toEqual(['Calle 19 con Carrera 10']),
);

it('busca sin tildes y con palabras incompletas', () => {
  expect(nombres('nieves')).toEqual(['Barrio Las Nieves']);
  expect(nombres('hosp raf')).toEqual(['Hospital San Rafael']);
});

it('no sugiere nada sin texto suficiente', () => {
  expect(nombres('c')).toEqual([]);
});
