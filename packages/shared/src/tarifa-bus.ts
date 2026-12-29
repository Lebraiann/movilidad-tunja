import { esDomingoOFestivo, minutoDelDia } from './calendario';

/**
 * Tarifas de bus urbano en Tunja (COP), según el Decreto 0006 de 2026, vigentes desde el
 * 2 de febrero de 2026. Horarios publicados por la Unión Temporal Mi Ruta.
 */
export const TARIFA_BUS_COP = {
  diurna: 2600,
  nocturnaDominicalFestiva: 2700,
} as const;

/** La franja diurna incluye las 06:00 y excluye las 19:00, hora de Colombia. */
export function tarifaBus(instante: Date): number {
  const minuto = minutoDelDia(instante);
  const esDiurna = minuto >= 6 * 60 && minuto < 19 * 60;
  return esDiurna && !esDomingoOFestivo(instante)
    ? TARIFA_BUS_COP.diurna
    : TARIFA_BUS_COP.nocturnaDominicalFestiva;
}
