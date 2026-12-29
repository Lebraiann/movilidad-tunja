/**
 * Tarifas de bus urbano en Tunja (COP), operador Unión Temporal Mi Ruta.
 * Pendiente: confirmar los valores vigentes con una fuente oficial.
 */
export const TARIFA_BUS_COP = {
  diurna: 2600,
  nocturnaDominicalFestiva: 2700,
} as const;

const HORA_INICIO_DIURNA = 6;
const HORA_FIN_DIURNA = 19;

/** Colombia usa UTC-5 todo el año, sin horario de verano. */
const DESFASE_COLOMBIA_MS = 5 * 60 * 60 * 1000;

/**
 * Tarifa que aplica en un instante dado, evaluada en hora de Colombia.
 * La franja diurna incluye las 06:00 y excluye las 19:00.
 */
export function tarifaBus(instante: Date, esFestivo = false): number {
  const local = new Date(instante.getTime() - DESFASE_COLOMBIA_MS);
  const hora = local.getUTCHours();
  const esDomingo = local.getUTCDay() === 0;
  const esDiurna = hora >= HORA_INICIO_DIURNA && hora < HORA_FIN_DIURNA;

  return esDiurna && !esDomingo && !esFestivo
    ? TARIFA_BUS_COP.diurna
    : TARIFA_BUS_COP.nocturnaDominicalFestiva;
}
