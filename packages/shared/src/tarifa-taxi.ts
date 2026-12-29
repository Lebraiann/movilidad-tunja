import { esDomingoOFestivo, minutoDelDia } from './calendario';

/** Decreto 590 de 2025 de Tunja, vigente desde el 5 de enero de 2026 (COP). */
export const TARIFA_TAXI_COP = {
  minima: 5800,
  banderazo: 3100,
  porCada100m: 133,
  porCada30sDetenido: 74,
  recargoNocturnoDominicalFestivo: 800,
  recargoSolicitud: 800,
  recargoTerminal: 700,
} as const;

export interface Carrera {
  metros: number;
  instante: Date;
  /** Pedido por teléfono o aplicación, no en la calle. */
  porSolicitud: boolean;
  alTerminal: boolean;
}

export interface Cotizacion {
  /** Sin paradas. */
  minimo: number;
  /** Con un tercio del viaje detenido en tráfico. */
  maximo: number;
  recargos: { concepto: string; valor: number }[];
}

const VELOCIDAD_M_POR_S = 6;
const redondear = (valor: number) => Math.ceil(valor / 100) * 100;

export function cotizarTaxi({ metros, instante, porSolicitud, alTerminal }: Carrera): Cotizacion {
  const t = TARIFA_TAXI_COP;
  const minuto = minutoDelDia(instante);
  const deNoche = minuto >= 20 * 60 || minuto < 5 * 60;
  const recargos: Cotizacion['recargos'] = [];
  if (deNoche || esDomingoOFestivo(instante))
    recargos.push({
      concepto: deNoche ? 'Nocturno' : 'Dominical o festivo',
      valor: t.recargoNocturnoDominicalFestivo,
    });
  if (porSolicitud) recargos.push({ concepto: 'Por pedirlo', valor: t.recargoSolicitud });
  if (alTerminal) recargos.push({ concepto: 'Terminal', valor: t.recargoTerminal });

  const extra = recargos.reduce((suma, { valor }) => suma + valor, 0);
  const recorrido = t.banderazo + Math.ceil(metros / 100) * t.porCada100m;
  const segundosDetenido = metros / VELOCIDAD_M_POR_S / 3;
  const espera = Math.ceil(segundosDetenido / 30) * t.porCada30sDetenido;
  return {
    minimo: redondear(Math.max(t.minima, recorrido) + extra),
    maximo: redondear(Math.max(t.minima, recorrido + espera) + extra),
    recargos,
  };
}
