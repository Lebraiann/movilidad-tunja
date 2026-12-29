import { z } from 'zod';

const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const rango = z
  .tuple([z.number().positive(), z.number().positive()])
  .refine(([min, max]) => min <= max, 'El mínimo supera al máximo');
const recorrido = z.array(z.string().min(3)).min(5);

export const rutaDecretoSchema = z.strictObject({
  codigo: z.string().regex(/^R\d{1,2}$/),
  /** Página del PDF donde está la ficha, para poder contrastarla. */
  pagina: z.number().int().min(1).max(35),
  /** Ida y vuelta. */
  longitudKm: z.number().positive(),
  recorridoMin: rango,
  frecuenciaMin: rango,
  flota: rango,
  ida: recorrido,
  vuelta: recorrido,
});

export const decretoSchema = z.strictObject({
  fuente: z.strictObject({
    titulo: z.string(),
    url: z.url(),
    sha256Pdf: z.string().regex(/^[0-9a-f]{64}$/),
  }),
  horario: z.strictObject({ inicio: hora, fin: hora }),
  rutas: z.array(rutaDecretoSchema).length(26),
});

export type RutaDecreto = z.infer<typeof rutaDecretoSchema>;
export type Decreto = z.infer<typeof decretoSchema>;

export const lugaresSchema = z.record(
  z.string(),
  z.strictObject({
    // Recuadro amplio alrededor de Tunja: detecta latitud y longitud invertidas.
    lat: z.number().min(5.4).max(5.65),
    lon: z.number().min(-73.5).max(-73.25),
    /** Metros alrededor del punto en los que se considera que el bus pasa por el lugar. */
    radio: z.number().int().positive().default(150),
    /** barrios: centro del barrio según la Alcaldía. osm: OpenStreetMap. */
    origen: z.enum(['barrios', 'osm']),
  }),
);
export type Lugares = z.infer<typeof lugaresSchema>;

/** Nombre en el decreto (normalizado) y sus equivalentes en OpenStreetMap. */
export const nombresSchema = z.record(z.string(), z.array(z.string()).min(1));
