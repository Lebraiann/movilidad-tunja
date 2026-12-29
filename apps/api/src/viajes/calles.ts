import { readFile } from 'node:fs/promises';
import { Cola } from '@movilidad/datos/cola';
import type { Grafo } from '@movilidad/datos/mapa-ciudad';
import type { Linea, Punto } from '@movilidad/shared';
import { DATA } from '../base/carpeta-datos.ts';

const METROS_POR_GRADO = 111_195;
const COS_LATITUD = Math.cos((5.54 * Math.PI) / 180);

export function metrosEntre(a: Punto, b: Punto): number {
  return Math.hypot((a.lon - b.lon) * COS_LATITUD, a.lat - b.lat) * METROS_POR_GRADO;
}

export interface Camino {
  metros: number;
  linea: Linea;
}

/** Camino más corto por la red vial, a pie o en carro. */
export class Calles {
  private readonly puntos: Punto[] = [];
  private readonly salidas: { hasta: number; metros: number; soloAPie: boolean }[][];

  constructor({ nodos, vias }: Grafo) {
    for (let i = 0; i < nodos.length; i += 2)
      this.puntos.push({ lon: nodos[i]! / 1e5, lat: nodos[i + 1]! / 1e5 });
    this.salidas = this.puntos.map(() => []);
    for (const { nodos: via, sentido } of vias) {
      for (let i = 1; i < via.length; i++) {
        const [a, b] = [via[i - 1]!, via[i]!];
        const metros = metrosEntre(this.puntos[a]!, this.puntos[b]!);
        this.salidas[a]!.push({ hasta: b, metros, soloAPie: false });
        this.salidas[b]!.push({ hasta: a, metros, soloAPie: sentido === 1 });
      }
    }
  }

  static async cargar() {
    return new Calles(JSON.parse(await readFile(new URL('ciudad/calles.json', DATA), 'utf8')));
  }

  private cercano(punto: Punto): number {
    let mejor = 0;
    let menor = Infinity;
    this.puntos.forEach((candidato, i) => {
      const metros = metrosEntre(punto, candidato);
      if (metros < menor) [mejor, menor] = [i, metros];
    });
    return mejor;
  }

  /** A*: la distancia en línea recta guía la búsqueda. */
  camino(origen: Punto, destino: Punto, aPie: boolean): Camino | undefined {
    const inicio = this.cercano(origen);
    const fin = this.cercano(destino);
    const meta = this.puntos[fin]!;
    const costos = new Map([[inicio, 0]]);
    const previos = new Map<number, number>();
    const cola = new Cola();
    cola.agregar(0, inicio);

    while (!cola.vacia) {
      const [estimado, nodo] = cola.sacar();
      if (nodo === fin) break;
      const costo = costos.get(nodo)!;
      if (estimado > costo + metrosEntre(this.puntos[nodo]!, meta) + 1e-6) continue;
      for (const { hasta, metros, soloAPie } of this.salidas[nodo]!) {
        if (soloAPie && !aPie) continue;
        const nuevo = costo + metros;
        if (nuevo >= (costos.get(hasta) ?? Infinity)) continue;
        costos.set(hasta, nuevo);
        previos.set(hasta, nodo);
        cola.agregar(nuevo + metrosEntre(this.puntos[hasta]!, meta), hasta);
      }
    }

    const metros = costos.get(fin);
    if (metros === undefined) return undefined;
    const nodos = [fin];
    for (let n = previos.get(fin); n !== undefined; n = previos.get(n)) nodos.push(n);
    const puntos = [origen, ...nodos.toReversed().map((n) => this.puntos[n]!), destino];
    return {
      metros:
        metros +
        metrosEntre(origen, this.puntos[inicio]!) +
        metrosEntre(this.puntos[fin]!, destino),
      linea: puntos.map(({ lon, lat }) => [lon, lat]),
    };
  }
}
