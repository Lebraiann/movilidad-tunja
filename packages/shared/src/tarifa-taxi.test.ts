import { expect, it } from 'vitest';
import { cotizarTaxi } from './tarifa-taxi';

const base = {
  metros: 4000,
  instante: new Date('2026-03-04T12:00:00-05:00'),
  porSolicitud: false,
  alTerminal: false,
};

it('suma banderazo y unidades', () => {
  // 3.100 + 40 × 133 = 8.420, redondeado a la centena.
  expect(cotizarTaxi(base).minimo).toBe(8500);
});

it('cobra al menos la carrera mínima', () => {
  expect(cotizarTaxi({ ...base, metros: 300 }).minimo).toBe(5800);
});

it.each([
  ['21:00', '2026-03-04T21:00:00-05:00', ['Nocturno']],
  ['04:59', '2026-03-04T04:59:00-05:00', ['Nocturno']],
  ['05:00', '2026-03-04T05:00:00-05:00', []],
  ['domingo de día', '2026-03-08T12:00:00-05:00', ['Dominical o festivo']],
  // El recargo es uno solo aunque coincidan noche y domingo.
  ['domingo de noche', '2026-03-08T21:00:00-05:00', ['Nocturno']],
])('recargo por horario: %s', (_caso, fecha, conceptos) => {
  const { recargos } = cotizarTaxi({ ...base, instante: new Date(fecha) });
  expect(recargos.map((r) => r.concepto)).toEqual(conceptos);
});
