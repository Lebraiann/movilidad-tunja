import { esDomingoOFestivo, minutoDelDia } from './calendario';

/** Horario de despacho del Decreto 0086 de 2026. */
export const HORARIO_BUS = { inicio: 5 * 60 + 30, fin: 22 * 60 } as const;
/** Desde esta hora conviene tener un plan alterno. */
const INICIO_NOCHE = 19 * 60 + 30;

export type EstadoServicio = 'normal' | 'baja-frecuencia' | 'sin-servicio';

export function estadoServicio(instante: Date): EstadoServicio {
  const minuto = minutoDelDia(instante);
  if (minuto < HORARIO_BUS.inicio || minuto >= HORARIO_BUS.fin) return 'sin-servicio';
  return minuto >= INICIO_NOCHE || esDomingoOFestivo(instante) ? 'baja-frecuencia' : 'normal';
}
