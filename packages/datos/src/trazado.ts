import { z } from 'zod';

const lugarSchema = z.strictObject({
  // Recuadro amplio alrededor de Tunja: detecta latitud y longitud invertidas.
  lat: z.number().min(5.4).max(5.65),
  lon: z.number().min(-73.5).max(-73.25),
  /** Rumbo en grados al ir hacia el sur. Elige la calzada en avenidas divididas. */
  rumboSur: z.number().int().min(0).max(359).optional(),
  /** barrios: centro del barrio según la Alcaldía. osm: OpenStreetMap. */
  origen: z.enum(['barrios', 'osm']),
});

export type Lugar = z.infer<typeof lugarSchema>;
export type Lugares = Record<string, Lugar>;

export const lugaresSchema = z.record(z.string(), lugarSchema);

/** Puntos que reemplazan a los de la fuente cuando se conoce mejor el recorrido. */
export const ajustesSchema = z.record(
  z.string(),
  z.strictObject({
    ida: z.array(z.string()).min(2),
    vuelta: z.array(z.string()).min(2),
    nota: z.string().min(1),
  }),
);

export const respuestaOsrmSchema = z.object({
  code: z.literal('Ok'),
  routes: z
    .array(
      z.object({
        distance: z.number().positive(),
        geometry: z.object({
          type: z.literal('LineString'),
          coordinates: z.array(z.tuple([z.number(), z.number()])).min(2),
        }),
        legs: z.array(
          z.object({ steps: z.array(z.object({ name: z.string(), distance: z.number() })) }),
        ),
      }),
    )
    .min(1),
  /** Distancia en metros entre cada punto pedido y la vía más cercana. */
  waypoints: z.array(z.object({ distance: z.number() })),
});

const TOLERANCIA_RUMBO = 50;

export function urlOsrm(servidor: string, lugares: Lugar[]): string {
  const coordenadas = lugares.map((l) => `${l.lon},${l.lat}`).join(';');
  const rumbos = lugares
    .map((lugar, i) => {
      if (lugar.rumboSur === undefined) return '';
      const haciaElSur = (lugares[i - 1] ?? lugar).lat > (lugares[i + 1] ?? lugar).lat;
      const rumbo = haciaElSur ? lugar.rumboSur : (lugar.rumboSur + 180) % 360;
      return `${rumbo},${TOLERANCIA_RUMBO}`;
    })
    .join(';');
  return `${servidor}/route/v1/driving/${coordenadas}?overview=full&geometries=geojson&steps=true&bearings=${rumbos}`;
}

/** Diferencia porcentual entre lo trazado (ida + vuelta) y la distancia oficial. */
export function desviacionPct(trazadoKm: number, oficialKm: number): number {
  return Math.round((trazadoKm / oficialKm - 1) * 1000) / 10;
}

const MAX_DESVIACION_PCT = 10;
/** Los buses urbanos no deberían recorrer la variante; OSRM la prefiere por rápida. */
const MAX_CIRCUNVALAR_KM = 1;

export function motivosDeRevision(trazado: {
  desviacion: number;
  circunvalarKm: number;
  lejosDeVia: string[];
}): string[] {
  const { desviacion, circunvalarKm, lejosDeVia } = trazado;
  const motivos = lejosDeVia.map((nombre) => `lejos de una vía: ${nombre}`);
  if (Math.abs(desviacion) > MAX_DESVIACION_PCT) {
    motivos.push(`distancia ${desviacion > 0 ? '+' : ''}${desviacion} % frente a la oficial`);
  }
  if (circunvalarKm > MAX_CIRCUNVALAR_KM) {
    motivos.push(`usa ${circunvalarKm.toFixed(1)} km de la Avenida Circunvalar`);
  }
  return motivos;
}
