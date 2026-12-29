import { z } from 'zod';

/** La fuente guarda las horas como fechas de 1899-12-31, al estilo de Excel. */
const hora = z
  .string()
  .regex(/^1899-12-31T([01]\d|2[0-3]):[0-5]\d:00\.000$/)
  .transform((valor) => valor.slice(11, 16));

const numero = z
  .string()
  .regex(/^\d+(\.\d+)?$/)
  .transform(Number)
  .pipe(z.number().positive());

/** En dominicales, "n/a" y el campo ausente significan que no hay dato. */
const numeroOpcional = z
  .union([z.literal('n/a').transform(() => null), numero])
  .optional()
  .transform((valor) => valor ?? null);

const horaOpcional = hora.optional().transform((valor) => valor ?? null);

/** Estricto: una columna nueva en la fuente debe revisarse, no ignorarse. */
export const filasCrudasSchema = z
  .array(
    z.strictObject({
      id: z.string(),
      cod: z.string().regex(/^R\d+[A-Z]*$/),
      sentido: z.enum(['IDA', 'VUELTA']),
      nombre: z.string().min(1),
      hora_inicio_lunes_a_sabado: hora,
      hora_fin_lunes_a_sabado: hora,
      hora_inicio_domingos_y: horaOpcional,
      hora_fin_domingos_y_festivos: horaOpcional,
      distancia_en_km: numero,
      frecuencia_en_minutos_lun: numero,
      tiempo_a_destino_en_minutos: numero,
      tiempo_total_en_minutos_lun: numero,
      frecuencia_en_minutos_dom: numeroOpcional,
      tiempo_total_en_minutos_dom: numeroOpcional,
      destino_en_minutos_dom_y: numeroOpcional,
    }),
  )
  .min(1);

export type FilaCruda = z.output<typeof filasCrudasSchema>[number];
