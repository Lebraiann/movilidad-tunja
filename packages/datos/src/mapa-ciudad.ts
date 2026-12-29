import { metrosEntre, type Coordenada } from './red-vial.ts';

export type Sitio = [nombre: string, tipo: 'barrio' | 'lugar' | 'cruce', lon: number, lat: number];

export interface Via {
  nodes: number[];
  geometry: { lat: number; lon: number }[];
  tags: Record<string, string>;
}

/** Grafo vial compacto: coordenadas en cienmilésimas de grado, cerca de un metro. */
export interface Grafo {
  /** lon, lat, lon, lat… */
  nodos: number[];
  /** sentido: 0 doble, 1 en el orden de los nodos. */
  vias: { nodos: number[]; sentido: 0 | 1 }[];
}

const CON_NOMENCLATURA = /^(calle|carrera|avenida|diagonal|transversal|autopista|vía|v[ií]a)\b/i;

/** En Tunja se ubica con cruces: "Calle 19 con Carrera 10". */
export function crucesDe(vias: Via[]): Sitio[] {
  const porNodo = new Map<number, { punto: Coordenada; nombres: Set<string> }>();
  for (const { nodes, geometry, tags } of vias) {
    const nombre = tags['name']?.trim();
    if (!nombre || !CON_NOMENCLATURA.test(nombre)) continue;
    nodes.forEach((id, i) => {
      const g = geometry[i]!;
      const nodo = porNodo.get(id) ?? { punto: [g.lon, g.lat], nombres: new Set() };
      nodo.nombres.add(nombre);
      porNodo.set(id, nodo);
    });
  }
  const cruces: Sitio[] = [];
  const puntos = new Map<string, Coordenada[]>();
  for (const { punto, nombres } of porNodo.values()) {
    const ordenados = [...nombres].sort((a, b) => a.localeCompare(b, 'es'));
    for (let i = 0; i < ordenados.length; i++) {
      for (let j = i + 1; j < ordenados.length; j++) {
        const nombre = `${ordenados[i]} con ${ordenados[j]}`;
        const previos = puntos.get(nombre) ?? [];
        // Una avenida de doble calzada cruza la misma calle dos veces.
        if (previos.some((p) => metrosEntre(p, punto) < 150)) continue;
        puntos.set(nombre, [...previos, punto]);
        const [lon, lat] = punto.map((g) => Math.round(g * 1e5) / 1e5) as Coordenada;
        cruces.push([nombre, 'cruce', lon, lat]);
      }
    }
  }
  return cruces;
}

/** Une los tramos sueltos de un límite en un anillo cerrado. */
export function unirAnillo(tramos: Coordenada[][]): Coordenada[] {
  const igual = (a?: Coordenada, b?: Coordenada) => a?.[0] === b?.[0] && a?.[1] === b?.[1];
  const [primero, ...resto] = tramos;
  const anillo = [...(primero ?? [])];
  while (resto.length > 0) {
    const fin = anillo.at(-1);
    const i = resto.findIndex((t) => igual(t[0], fin) || igual(t.at(-1), fin));
    const tramo = resto.splice(i, 1)[0];
    if (i < 0 || !tramo) throw new Error('El límite tiene huecos');
    anillo.push(...(igual(tramo[0], fin) ? tramo : tramo.toReversed()).slice(1));
  }
  if (!igual(anillo[0], anillo.at(-1))) throw new Error('El límite no cierra');
  return anillo;
}

/** Calles transitables en carro, sin caminos privados ni islas sin conexión. */
export function grafoDe(todas: Via[]): Grafo {
  const vias = todas.filter(
    ({ tags }) =>
      !['service', 'track'].includes(tags['highway'] ?? '') &&
      !['private', 'no'].includes(tags['access'] ?? ''),
  );
  const padre = new Map<number, number>();
  const raiz = (id: number): number => {
    let r = id;
    while (padre.get(r) !== undefined && padre.get(r) !== r) r = padre.get(r)!;
    padre.set(id, r);
    return r;
  };
  for (const { nodes } of vias)
    for (const id of nodes) if (raiz(id) !== raiz(nodes[0]!)) padre.set(raiz(id), raiz(nodes[0]!));

  const tamano = new Map<number, number>();
  for (const { nodes } of vias)
    tamano.set(raiz(nodes[0]!), (tamano.get(raiz(nodes[0]!)) ?? 0) + nodes.length);
  const mayor = [...tamano].sort((a, b) => b[1] - a[1])[0]?.[0];

  const indice = new Map<number, number>();
  const grafo: Grafo = { nodos: [], vias: [] };
  for (const { nodes, geometry, tags } of vias) {
    if (raiz(nodes[0]!) !== mayor) continue;
    const nodos = nodes.map((id, i) => {
      const previo = indice.get(id);
      if (previo !== undefined) return previo;
      const g = geometry[i]!;
      grafo.nodos.push(Math.round(g.lon * 1e5), Math.round(g.lat * 1e5));
      indice.set(id, indice.size);
      return indice.size - 1;
    });
    const alReves = tags['oneway'] === '-1';
    const unSentido =
      alReves ||
      ['yes', '1', 'true'].includes(tags['oneway'] ?? '') ||
      tags['junction'] === 'roundabout';
    grafo.vias.push({ nodos: alReves ? nodos.toReversed() : nodos, sentido: unSentido ? 1 : 0 });
  }
  return grafo;
}
