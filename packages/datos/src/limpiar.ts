import type { FilaCruda } from './esquema.ts';
import { normalizarPunto, separarPuntos } from './puntos.ts';

export interface Servicio {
  /** Hora local HH:MM. */
  inicio: string;
  fin: string;
  frecuenciaMin: number;
  tiempoADestinoMin: number;
  tiempoTotalMin: number;
}

export interface Recorrido {
  nombreOriginal: string;
  /** Puntos de paso en orden. No son paradas: la fuente no trae coordenadas. */
  puntos: string[];
}

export interface Ruta {
  codigo: string;
  /** Igual en ambos sentidos en la fuente; parece ser el recorrido completo. */
  distanciaKm: number;
  lunesASabado: Servicio;
  /** null cuando la fuente no reporta servicio. */
  domingosYFestivos: Servicio | null;
  ida: Recorrido;
  vuelta: Recorrido;
}

export interface Aviso {
  ruta: string;
  tipo: 'sin-dominical' | 'dominical-termina-despues' | 'punto-desconocido' | 'vuelta-no-inversa';
  detalle: string;
}

function lunesASabado(fila: FilaCruda): Servicio {
  return {
    inicio: fila.hora_inicio_lunes_a_sabado,
    fin: fila.hora_fin_lunes_a_sabado,
    frecuenciaMin: fila.frecuencia_en_minutos_lun,
    tiempoADestinoMin: fila.tiempo_a_destino_en_minutos,
    tiempoTotalMin: fila.tiempo_total_en_minutos_lun,
  };
}

function domingosYFestivos(fila: FilaCruda): Servicio | null {
  const inicio = fila.hora_inicio_domingos_y;
  const fin = fila.hora_fin_domingos_y_festivos;
  const frecuenciaMin = fila.frecuencia_en_minutos_dom;
  const tiempoADestinoMin = fila.destino_en_minutos_dom_y;
  const tiempoTotalMin = fila.tiempo_total_en_minutos_dom;
  const valores = [inicio, fin, frecuenciaMin, tiempoADestinoMin, tiempoTotalMin];

  if (valores.every((valor) => valor === null)) return null;
  if (
    inicio === null ||
    fin === null ||
    frecuenciaMin === null ||
    tiempoADestinoMin === null ||
    tiempoTotalMin === null
  ) {
    throw new Error(`${fila.cod}: servicio dominical incompleto en la IDA`);
  }
  return { inicio, fin, frecuenciaMin, tiempoADestinoMin, tiempoTotalMin };
}

/**
 * La operación es por ruta, así que ambos sentidos deben coincidir. La fuente deja
 * vacíos los tiempos dominicales de la VUELTA; esos dos campos se toman de la IDA.
 */
function verificarMismaOperacion(ida: FilaCruda, vuelta: FilaCruda): void {
  const operacion = (fila: FilaCruda) =>
    JSON.stringify([
      fila.distancia_en_km,
      lunesASabado(fila),
      fila.hora_inicio_domingos_y,
      fila.hora_fin_domingos_y_festivos,
      fila.frecuencia_en_minutos_dom,
    ]);
  const difiere = (a: number | null, b: number | null) => b !== null && a !== b;

  if (
    operacion(ida) !== operacion(vuelta) ||
    difiere(ida.tiempo_total_en_minutos_dom, vuelta.tiempo_total_en_minutos_dom) ||
    difiere(ida.destino_en_minutos_dom_y, vuelta.destino_en_minutos_dom_y)
  ) {
    throw new Error(`${ida.cod}: la operación de IDA y VUELTA no coincide`);
  }
}

export function limpiarRutas(filas: FilaCruda[]): { rutas: Ruta[]; avisos: Aviso[] } {
  const avisos: Aviso[] = [];

  const recorrido = (fila: FilaCruda): Recorrido => {
    const puntos = separarPuntos(fila.nombre).map((texto) => {
      const punto = normalizarPunto(texto);
      if (!punto.reconocido) {
        avisos.push({
          ruta: fila.cod,
          tipo: 'punto-desconocido',
          detalle: `${fila.sentido}: "${texto}"`,
        });
      }
      return punto.nombre;
    });
    return { nombreOriginal: fila.nombre, puntos };
  };

  const rutas = [...Map.groupBy(filas, (fila) => fila.cod)].map(([codigo, grupo]): Ruta => {
    const ida = grupo.find((fila) => fila.sentido === 'IDA');
    const vuelta = grupo.find((fila) => fila.sentido === 'VUELTA');
    if (!ida || !vuelta || grupo.length !== 2) {
      throw new Error(`${codigo}: se esperaba exactamente una IDA y una VUELTA`);
    }
    verificarMismaOperacion(ida, vuelta);

    const ruta: Ruta = {
      codigo,
      distanciaKm: ida.distancia_en_km,
      lunesASabado: lunesASabado(ida),
      domingosYFestivos: domingosYFestivos(ida),
      ida: recorrido(ida),
      vuelta: recorrido(vuelta),
    };

    if (!ruta.domingosYFestivos) {
      avisos.push({
        ruta: codigo,
        tipo: 'sin-dominical',
        detalle: 'La fuente no reporta servicio en domingos y festivos',
      });
    } else if (ruta.domingosYFestivos.fin > ruta.lunesASabado.fin) {
      avisos.push({
        ruta: codigo,
        tipo: 'dominical-termina-despues',
        detalle: `Domingo ${ruta.domingosYFestivos.fin}, lunes a sábado ${ruta.lunesASabado.fin}`,
      });
    }
    if (ruta.ida.puntos.toReversed().join('|') !== ruta.vuelta.puntos.join('|')) {
      avisos.push({
        ruta: codigo,
        tipo: 'vuelta-no-inversa',
        detalle: `IDA: ${ruta.ida.puntos.join(' > ')} / VUELTA: ${ruta.vuelta.puntos.join(' > ')}`,
      });
    }
    return ruta;
  });

  const orden = new Intl.Collator('es', { numeric: true });
  rutas.sort((a, b) => orden.compare(a.codigo, b.codigo));
  avisos.sort((a, b) => orden.compare(a.ruta, b.ruta));
  return { rutas, avisos };
}
