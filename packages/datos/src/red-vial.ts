import { z } from 'zod';

export type Coordenada = [lon: number, lat: number];

export const redSchema = z.object({
  elements: z.array(
    z.object({
      nodes: z.array(z.number()),
      geometry: z.array(z.object({ lat: z.number(), lon: z.number() })),
      tags: z.record(z.string(), z.string()),
    }),
  ),
});

export interface Tramo {
  desde: number;
  hasta: number;
  metros: number;
  /** Nombres normalizados de la vía: principal y alternativos. */
  nombres: string[];
  a: Coordenada;
  b: Coordenada;
  /** Índice del tramo contrario, o -1 si es de un solo sentido. */
  contrario: number;
}

export interface RedVial {
  tramos: Tramo[];
  /** Índices de los tramos que salen de cada nodo. */
  salidas: Map<number, number[]>;
}

/** Compara nombres sin tildes, aclaraciones entre paréntesis ni sentido de marcha. */
export function normalizar(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/^despacho /, '')
    .replace(/ al (norte|sur|oriente|occidente)$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function metrosEntre([lonA, latA]: Coordenada, [lonB, latB]: Coordenada): number {
  const x = (lonB - lonA) * Math.cos(((latA + latB) / 2) * (Math.PI / 180));
  return Math.hypot(x, latB - latA) * 111_195;
}

export function construirRed(red: z.infer<typeof redSchema>): RedVial {
  const tramos: Tramo[] = [];
  const salidas = new Map<number, number[]>();
  const agregar = (tramo: Tramo) => {
    const lista = salidas.get(tramo.desde);
    if (lista) lista.push(tramos.length);
    else salidas.set(tramo.desde, [tramos.length]);
    return tramos.push(tramo) - 1;
  };

  for (const { nodes, geometry, tags } of red.elements) {
    if (tags['access'] === 'private' || tags['access'] === 'no') continue;
    const nombres = [tags['name'], tags['alt_name'], tags['ref'] && `ref ${tags['ref']}`]
      .flatMap((n) => n?.split(';') ?? [])
      .map(normalizar);
    const unSentido =
      ['yes', '1', 'true'].includes(tags['oneway'] ?? '') || tags['junction'] === 'roundabout';
    const alReves = tags['oneway'] === '-1';

    for (let i = 1; i < nodes.length; i++) {
      const [n1, n2] = [nodes[i - 1]!, nodes[i]!];
      const [g1, g2] = [geometry[i - 1]!, geometry[i]!];
      const a: Coordenada = [g1.lon, g1.lat];
      const b: Coordenada = [g2.lon, g2.lat];
      const metros = metrosEntre(a, b);
      const ida = alReves
        ? -1
        : agregar({ desde: n1, hasta: n2, metros, nombres, a, b, contrario: -1 });
      if (unSentido) continue;
      const vuelta = agregar({
        desde: n2,
        hasta: n1,
        metros,
        nombres,
        a: b,
        b: a,
        contrario: ida,
      });
      if (ida >= 0) tramos[ida]!.contrario = vuelta;
    }
  }
  return { tramos, salidas };
}
