/** Diferencia máxima entre lo trazado (ida y vuelta) y la longitud del decreto. */
export const MAX_DESVIACION_PCT = 15;
/** Parte mínima de las calles y lugares ubicados por los que debe pasar cada sentido. */
export const MIN_COBERTURA = 0.8;

export interface Opcion {
  desviacionPct: number;
  cobertura: number;
}

/**
 * Entre las opciones que respetan la longitud oficial, escoge la que pasa por más calles
 * nombradas. Si ninguna la respeta, devuelve la más cercana, sin aceptar.
 */
export function elegirOpcion<T extends Opcion>(opciones: T[]): { opcion: T; aceptada: boolean } {
  const lejos = (o: T) => Math.abs(o.desviacionPct);
  const dentro = opciones
    .filter((o) => lejos(o) <= MAX_DESVIACION_PCT)
    .sort((a, b) => b.cobertura - a.cobertura || lejos(a) - lejos(b));
  const opcion = dentro[0] ?? [...opciones].sort((a, b) => lejos(a) - lejos(b))[0];
  if (!opcion) throw new Error('No hay opciones para escoger');
  return { opcion, aceptada: dentro.length > 0 && opcion.cobertura >= MIN_COBERTURA };
}
