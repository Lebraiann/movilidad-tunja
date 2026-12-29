import { expect, it } from 'vitest';
import { esFestivo } from './calendario';
import { estadoServicio } from './servicio';

it('reconoce los 18 festivos de 2026 en Colombia', () => {
  const festivos: string[] = [];
  for (let dia = 0; dia < 365; dia++) {
    const fecha = new Date(Date.UTC(2026, 0, 1 + dia, 17));
    if (esFestivo(fecha)) festivos.push(fecha.toISOString().slice(5, 10));
  }
  expect(festivos).toEqual([
    '01-01',
    '01-12',
    '03-23',
    '04-02',
    '04-03',
    '05-01',
    '05-18',
    '06-08',
    '06-15',
    '06-29',
    '07-20',
    '08-07',
    '08-17',
    '10-12',
    '11-02',
    '11-16',
    '12-08',
    '12-25',
  ]);
});

it.each([
  ['miércoles al mediodía', '2026-03-04T12:00:00-05:00', 'normal'],
  ['miércoles a las 19:30', '2026-03-04T19:30:00-05:00', 'baja-frecuencia'],
  ['domingo', '2026-03-08T12:00:00-05:00', 'baja-frecuencia'],
  ['22:00', '2026-03-04T22:00:00-05:00', 'sin-servicio'],
  ['05:29', '2026-03-04T05:29:00-05:00', 'sin-servicio'],
])('estadoServicio: %s', (_caso, fecha, esperado) => {
  expect(estadoServicio(new Date(fecha))).toBe(esperado);
});
