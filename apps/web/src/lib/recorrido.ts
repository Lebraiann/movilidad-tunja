export type Coordenada = [lon: number, lat: number];

export interface Recorrido {
  coordenadas: Coordenada[];
  /** Metros desde el inicio hasta cada vértice. */
  acumulado: number[];
  largo: number;
}

const METROS_POR_GRADO = 111_320;

/** Aproximación plana: de sobra para tramos cortos a escala de ciudad. */
function delta(a: Coordenada, b: Coordenada): { este: number; norte: number } {
  const latitud = (((a[1] + b[1]) / 2) * Math.PI) / 180;
  return {
    este: (b[0] - a[0]) * METROS_POR_GRADO * Math.cos(latitud),
    norte: (b[1] - a[1]) * METROS_POR_GRADO,
  };
}

export function crearRecorrido(coordenadas: Coordenada[]): Recorrido {
  if (coordenadas.length < 2) throw new Error('Un recorrido necesita al menos dos puntos');
  const acumulado = [0];
  for (let i = 1; i < coordenadas.length; i++) {
    const { este, norte } = delta(coordenadas[i - 1]!, coordenadas[i]!);
    acumulado.push(acumulado[i - 1]! + Math.hypot(este, norte));
  }
  return { coordenadas, acumulado, largo: acumulado.at(-1)! };
}

export function puntoEn({ coordenadas, acumulado, largo }: Recorrido, metros: number): Coordenada {
  const m = Math.min(Math.max(metros, 0), largo);
  let bajo = 0;
  let alto = acumulado.length - 1;
  while (alto - bajo > 1) {
    const medio = (bajo + alto) >> 1;
    if (acumulado[medio]! <= m) bajo = medio;
    else alto = medio;
  }
  const tramo = acumulado[alto]! - acumulado[bajo]!;
  const t = tramo === 0 ? 0 : (m - acumulado[bajo]!) / tramo;
  const a = coordenadas[bajo]!;
  const b = coordenadas[alto]!;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Rumbo en radianes desde el norte, en sentido horario; promedia para suavizar curvas. */
export function rumboEn(recorrido: Recorrido, metros: number, ventana = 14): number {
  const { este, norte } = delta(
    puntoEn(recorrido, metros - ventana),
    puntoEn(recorrido, metros + ventana),
  );
  return Math.atan2(este, norte);
}

/** Buses necesarios para sostener la frecuencia en un sentido. */
export function busesEnServicio(tiempoADestinoMin: number, frecuenciaMin: number): number {
  return Math.max(1, Math.round(tiempoADestinoMin / frecuenciaMin));
}
