import { Cola } from './cola.ts';
import type { Lugares } from './decreto.ts';
import { metrosEntre, normalizar, type Coordenada, type RedVial } from './red-vial.ts';

const OMITIR_LUGAR = 800;
/** El primer y el último paso definen la ruta: solo se omiten si no hay cómo llegar. */
const OMITIR_EXTREMO = 20_000;
/** Recorrer una vía que el decreto no nombra cuesta más que una nombrada. */
const FUERA_DE_RECORRIDO = 1.8;
const GIRO_EN_U = 250;

interface Paso {
  nombre: string;
  esCalle: boolean;
  tramos: Set<number>;
  centro?: Coordenada;
}

export interface PasoRecorrido {
  nombre: string;
  /** Lugar de referencia, a diferencia de una calle. */
  esLugar: boolean;
  /** Punto donde empieza, y metros desde el inicio del recorrido. */
  coordenada: Coordenada;
  metros: number;
}

export interface Trazado {
  coordenadas: Coordenada[];
  km: number;
  /** Calles y lugares del decreto por los que pasa el trazado. */
  recorridos: PasoRecorrido[];
  /** Existen en el mapa, pero el trazado no logró pasar por ellos. */
  omitidos: string[];
  /** No aparecen en el mapa. */
  sinUbicar: string[];
  /** Parte de los pasos ubicados por los que sí pasa, de 0 a 1. */
  cobertura: number;
}

function ubicarPasos(
  red: RedVial,
  recorrido: string[],
  lugares: Lugares,
  equivalencias: Record<string, string[]>,
) {
  const pasos: Paso[] = [];
  const sinUbicar: string[] = [];
  for (const nombre of recorrido) {
    const clave = normalizar(nombre);
    const lugar = lugares[clave];
    const tramos = new Set<number>();
    if (lugar) {
      const centro: Coordenada = [lugar.lon, lugar.lat];
      red.tramos.forEach((t, i) => {
        if (Math.min(metrosEntre(t.a, centro), metrosEntre(t.b, centro)) <= lugar.radio)
          tramos.add(i);
      });
      if (tramos.size > 0) pasos.push({ nombre, esCalle: false, tramos, centro });
    } else {
      const nombres = new Set([clave, ...(equivalencias[clave] ?? []).map(normalizar)]);
      red.tramos.forEach((t, i) => {
        if (t.nombres.some((n) => nombres.has(n))) tramos.add(i);
      });
      if (tramos.size > 0) pasos.push({ nombre, esCalle: true, tramos });
    }
    if (tramos.size === 0) sinUbicar.push(nombre);
  }
  return { pasos, sinUbicar };
}

/**
 * Camino más corto que recorre, en orden, las calles y lugares del decreto.
 * Es Dijkstra sobre pares (tramo, paso): se avanza de paso al entrar a un tramo que le corresponde.
 */
export function seguirCalles(
  red: RedVial,
  recorrido: string[],
  lugares: Lugares,
  equivalencias: Record<string, string[]>,
  /** Metros de desvío que se aceptan para no omitir una calle que nombra el decreto. */
  desvioPorCalle: number,
): Trazado {
  const { pasos, sinUbicar } = ubicarPasos(red, recorrido, lugares, equivalencias);
  const total = pasos.length;
  if (total < 2) throw new Error('El recorrido no tiene suficientes puntos conocidos');

  const costoOmitir = [0];
  pasos.forEach((paso, i) => {
    const esExtremo = i === 0 || i === total - 1;
    const costo = esExtremo ? OMITIR_EXTREMO : paso.esCalle ? desvioPorCalle : OMITIR_LUGAR;
    costoOmitir.push(costoOmitir.at(-1)! + costo);
  });
  const omitir = (desde: number, hasta: number) => costoOmitir[hasta]! - costoOmitir[desde]!;

  const costos = new Float64Array(red.tramos.length * total).fill(Infinity);
  const previos = new Int32Array(costos.length).fill(-1);
  const cola = new Cola();
  const visitar = (estado: number, costo: number, previo: number) => {
    if (costo >= costos[estado]!) return;
    costos[estado] = costo;
    previos[estado] = previo;
    cola.agregar(costo, estado);
  };
  const lejosDelCentro = (paso: Paso, punto: Coordenada) =>
    paso.centro ? metrosEntre(paso.centro, punto) : 0;

  // Puede empezar en un paso posterior, pagando los que omite.
  for (let p = 0; p < Math.min(3, total); p++) {
    for (const t of pasos[p]!.tramos) {
      const tramo = red.tramos[t]!;
      visitar(t * total + p, omitir(0, p) + lejosDelCentro(pasos[p]!, tramo.a) + tramo.metros, -1);
    }
  }

  let final = -1;
  let costoFinal = Infinity;
  while (!cola.vacia) {
    const [costo, estado] = cola.sacar();
    if (costo > costos[estado]!) continue;
    if (costo >= costoFinal) break;
    const paso = estado % total;
    const actual = red.tramos[(estado - paso) / total]!;

    const cierre =
      costo +
      omitir(paso + 1, total) +
      (paso === total - 1 ? lejosDelCentro(pasos[paso]!, actual.b) : 0);
    if (cierre < costoFinal) {
      costoFinal = cierre;
      final = estado;
    }

    for (const t of red.salidas.get(actual.hasta) ?? []) {
      const tramo = red.tramos[t]!;
      const enU = tramo.contrario >= 0 && red.tramos[tramo.contrario] === actual;
      const base = costo + (enU ? GIRO_EN_U : 0);
      visitar(
        t * total + paso,
        base + tramo.metros * (pasos[paso]!.tramos.has(t) ? 1 : FUERA_DE_RECORRIDO),
        estado,
      );
      for (let p = paso + 1; p < Math.min(paso + 6, total); p++) {
        if (pasos[p]!.tramos.has(t))
          visitar(t * total + p, base + omitir(paso + 1, p) + tramo.metros, estado);
      }
    }
  }

  const estados: number[] = [];
  for (let e = final; e >= 0; e = previos[e]!) estados.push(e);
  estados.reverse();

  const coordenadas: Coordenada[] = [];
  const recorridos: Trazado['recorridos'] = [];
  const usados = new Set<number>();
  let metros = 0;
  for (const estado of estados) {
    const paso = estado % total;
    const tramo = red.tramos[(estado - paso) / total]!;
    if (coordenadas.length === 0) coordenadas.push(tramo.a);
    coordenadas.push(tramo.b);
    if (!usados.has(paso)) {
      usados.add(paso);
      const { nombre, esCalle } = pasos[paso]!;
      recorridos.push({
        nombre,
        esLugar: !esCalle,
        coordenada: tramo.a,
        metros: Math.round(metros),
      });
    }
    metros += tramo.metros;
  }
  return {
    coordenadas,
    km: metros / 1000,
    recorridos,
    omitidos: pasos.filter((_, i) => !usados.has(i)).map((p) => p.nombre),
    sinUbicar,
    cobertura: usados.size / total,
  };
}
