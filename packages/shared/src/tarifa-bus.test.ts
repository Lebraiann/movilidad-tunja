import { describe, expect, it } from 'vitest';
import { tarifaBus } from './tarifa-bus';

describe('tarifaBus', () => {
  // 2026-03-04 es miércoles; 2026-03-08 es domingo.
  it.each([
    ['05:59 entre semana', '2026-03-04T05:59:59-05:00', 2700],
    ['06:00 entre semana', '2026-03-04T06:00:00-05:00', 2600],
    ['18:59 entre semana', '2026-03-04T18:59:59-05:00', 2600],
    ['19:00 entre semana', '2026-03-04T19:00:00-05:00', 2700],
    ['domingo al mediodía', '2026-03-08T12:00:00-05:00', 2700],
    ['sábado de día', '2026-03-07T12:00:00-05:00', 2600],
  ])('%s', (_caso, fecha, esperado) => {
    expect(tarifaBus(new Date(fecha))).toBe(esperado);
  });

  it('cobra tarifa especial en festivos', () => {
    expect(tarifaBus(new Date('2026-03-04T12:00:00-05:00'), true)).toBe(2700);
  });
});
