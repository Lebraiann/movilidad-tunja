import { z } from 'zod';

const puntoSchema = z.strictObject({
  nombre: z.string().min(1),
  // Recuadro amplio alrededor de Tunja: detecta latitud y longitud invertidas.
  lat: z.number().min(5.4).max(5.65),
  lon: z.number().min(-73.5).max(-73.25),
  /** Grados desde el norte. Elige la calzada correcta en avenidas divididas. */
  rumbo: z.number().int().min(0).max(359).optional(),
  /**
   * barrios: centro del barrio según la Alcaldía. osm: ubicado en OpenStreetMap.
   * supuesto: no figura en el dataset de rutas; se agregó para ajustar la distancia.
   */
  origen: z.enum(['barrios', 'osm', 'supuesto']),
});

export const puntosSchema = z
  .array(
    z.strictObject({
      codigo: z.string(),
      sentido: z.enum(['ida', 'vuelta']),
      puntos: z.array(puntoSchema).min(2),
    }),
  )
  .min(1);

export type Punto = z.infer<typeof puntoSchema>;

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
      }),
    )
    .min(1),
  /** Distancia en metros entre cada punto pedido y la vía más cercana. */
  waypoints: z.array(z.object({ distance: z.number() })),
});

const TOLERANCIA_RUMBO = 50;

export function urlOsrm(servidor: string, puntos: Punto[]): string {
  const coordenadas = puntos.map((p) => `${p.lon},${p.lat}`).join(';');
  const rumbos = puntos
    .map((p) => (p.rumbo === undefined ? '' : `${p.rumbo},${TOLERANCIA_RUMBO}`))
    .join(';');
  return `${servidor}/route/v1/driving/${coordenadas}?overview=full&geometries=geojson&bearings=${rumbos}`;
}

/** Diferencia porcentual entre lo trazado (ida + vuelta) y la distancia oficial. */
export function desviacionPct(trazadoKm: number, oficialKm: number): number {
  return Math.round((trazadoKm / oficialKm - 1) * 1000) / 10;
}
