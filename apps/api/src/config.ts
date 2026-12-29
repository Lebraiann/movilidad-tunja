import { randomBytes } from 'node:crypto';
import { z } from 'zod';

const opcional = z
  .string()
  .optional()
  .transform((valor) => valor || undefined);

const entornoSchema = z.object({
  NODE_ENV: opcional,
  /** Railway y otros servicios asignan el puerto en PORT. */
  PORT: z.coerce.number().int().optional(),
  PUERTO_API: z.coerce.number().int().default(4000),
  /** Direcciones desde las que se abre la web, separadas por coma. */
  ORIGENES: z.string().default('http://localhost:3000'),
  /**
   * Proxies de confianza delante de la API. Mal puesto, permite falsear la IP. Next reenvía el
   * X-Forwarded-For que reciba: en producción, el borde delante de la web debe sobrescribirlo.
   */
  PROXIES: z.coerce.number().int().min(0).default(1),
  /**
   * Secreto que comparten la web y la API. Con él, la API solo atiende a la web y confía en la IP
   * que esta le indica.
   */
  CLAVE_PROXY: opcional.pipe(z.string().min(32).optional()),
  DATABASE_URL: opcional,
  /** Certificado raíz (PEM) si el servidor de PostgreSQL no usa uno público, como Supabase. */
  DATABASE_CA: opcional,
  /** Carpeta de la base embebida. Vacía: en memoria. */
  BASE_LOCAL: z.string().default('.datos/postgres'),
  REDIS_URL: opcional,
  JWT_SECRETO: opcional.pipe(z.string().min(32).optional()),
  ADMIN_CORREO: opcional,
  RESEND_API_KEY: opcional,
  CORREO_REMITENTE: opcional,
  TURNSTILE_SECRETO: opcional,
});

const REQUERIDAS_EN_PRODUCCION = [
  'ORIGENES',
  'CLAVE_PROXY',
  'DATABASE_URL',
  'REDIS_URL',
  'JWT_SECRETO',
  'RESEND_API_KEY',
  'CORREO_REMITENTE',
  'TURNSTILE_SECRETO',
] as const;

export type Config = ReturnType<typeof leerConfig>;

export function leerConfig(entorno: NodeJS.ProcessEnv = process.env) {
  const e = entornoSchema.parse(entorno);
  const produccion = e.NODE_ENV === 'production';
  const faltan = REQUERIDAS_EN_PRODUCCION.filter((nombre) => !entorno[nombre]);
  if (produccion && faltan.length > 0)
    throw new Error(`En producción faltan: ${faltan.join(', ')}`);
  return {
    /** Sin servicios externos: base embebida y correos en pantalla. Nunca en producción. */
    demo: !produccion,
    puerto: e.PORT ?? e.PUERTO_API,
    origenes: e.ORIGENES.split(',').map((origen) => origen.trim()),
    proxies: e.PROXIES,
    claveProxy: e.CLAVE_PROXY,
    baseUrl: e.DATABASE_URL,
    // Algunos paneles guardan los saltos de línea como \\n.
    baseCa: e.DATABASE_CA?.replaceAll('\\n', '\n'),
    /** Fuera de la demostración se cifra y se verifica, salvo `?sslmode=disable` explícito. */
    baseTls: produccion && !e.DATABASE_URL?.includes('sslmode=disable'),
    baseLocal: e.BASE_LOCAL,
    redisUrl: e.REDIS_URL,
    // En la demostración las sesiones se invalidan al reiniciar.
    secreto: e.JWT_SECRETO ?? randomBytes(32).toString('base64url'),
    adminCorreo: e.ADMIN_CORREO?.toLowerCase(),
    correo:
      e.RESEND_API_KEY && e.CORREO_REMITENTE
        ? { llave: e.RESEND_API_KEY, remitente: e.CORREO_REMITENTE }
        : undefined,
    turnstileSecreto: e.TURNSTILE_SECRETO,
  };
}

export const CONFIG = Symbol('config');
