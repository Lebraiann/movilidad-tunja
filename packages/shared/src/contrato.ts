import { z } from 'zod';

/** Entradas y respuestas de la API. La web y el servidor usan las mismas definiciones. */

// Recuadro que cubre todas las rutas. El límite exacto lo valida la base de datos.
export const puntoSchema = z.strictObject({
  lat: z.number().min(5.4).max(5.67),
  lon: z.number().min(-73.5).max(-73.2),
});
export type Punto = z.infer<typeof puntoSchema>;

const instante = z.iso.datetime({ offset: true });

export const planearSchema = z.strictObject({
  origen: puntoSchema,
  destino: puntoSchema,
  salida: instante.optional(),
});
export const cotizarSchema = planearSchema.extend({ porSolicitud: z.boolean().default(true) });

const correo = z.string().trim().toLowerCase().max(254).pipe(z.email('Escribe un correo válido'));
const clave = z.string().min(10, 'Usa al menos 10 caracteres').max(128);
const codigo = z.string().regex(/^\d{6}$/, 'Son 6 dígitos');

export const registroSchema = z.strictObject({
  nombre: z.string().trim().min(2, 'Escribe tu nombre').max(60),
  correo,
  clave,
  antibot: z.string().max(4096).optional(),
});
export const verificarSchema = z.strictObject({ correo, codigo });
export const entrarSchema = z.strictObject({ correo, clave: z.string().min(1).max(128) });
export const recuperarSchema = z.strictObject({ correo });
export const claveNuevaSchema = z.strictObject({ correo, codigo, clave });
export const borrarCuentaSchema = z.strictObject({ clave: z.string().min(1).max(128) });

export const ROLES = ['pasajero', 'conductor_verificado', 'moderador', 'admin'] as const;
export type Rol = (typeof ROLES)[number];
export const cambiarRolSchema = z.strictObject({ correo, rol: z.enum(ROLES) });

export interface Usuario {
  id: string;
  nombre: string;
  correo: string;
  rol: Rol;
  reputacion: number;
}

export const TIPOS_REPORTE = ['bus-pasando', 'bus-lleno', 'desvio', 'trancon'] as const;
export type TipoReporte = (typeof TIPOS_REPORTE)[number];
export const reporteNuevoSchema = z.strictObject({
  tipo: z.enum(TIPOS_REPORTE),
  punto: puntoSchema,
  ruta: z
    .string()
    .regex(/^R([1-9]|1\d|2[0-6])$/)
    .optional(),
});
export const votoSchema = z.strictObject({ vale: z.boolean() });

export interface Reporte {
  id: string;
  tipo: TipoReporte;
  ruta: string | null;
  /** Centro de una celda de unos 150 m, no el punto exacto. */
  punto: Punto;
  creadoEn: string;
  expiraEn: string;
  aFavor: number;
  enContra: number;
}

export const UNIVERSIDADES = {
  uptc: { nombre: 'UPTC', lat: 5.5522, lon: -73.35804 },
  uniboyaca: { nombre: 'Universidad de Boyacá', lat: 5.56735, lon: -73.33855 },
  santoto: { nombre: 'Universidad Santo Tomás', lat: 5.54902, lon: -73.34431 },
  jdc: { nombre: 'Juan de Castellanos', lat: 5.52455, lon: -73.36523 },
} as const;
export type Universidad = keyof typeof UNIVERSIDADES;

export const cupoNuevoSchema = z.strictObject({
  universidad: z.enum(['uptc', 'uniboyaca', 'santoto', 'jdc']),
  /** Hacia la universidad, o desde ella. */
  haciaUniversidad: z.boolean(),
  /** El otro extremo del trayecto. */
  punto: puntoSchema,
  salida: instante,
  cupos: z.number().int().min(1).max(4),
});
export const responderSolicitudSchema = z.strictObject({ aceptar: z.boolean() });

export interface SolicitudCupo {
  id: string;
  estado: 'pendiente' | 'aceptada' | 'rechazada';
  /** Quien pide el cupo, o el conductor si la solicitud es propia. */
  nombre: string;
  /** Correo institucional. Solo visible tras aceptar. */
  contacto: string | null;
}
export interface Cupo {
  id: string;
  conductor: string;
  universidad: Universidad;
  haciaUniversidad: boolean;
  /** Aproximado a unos 150 m. */
  punto: Punto;
  salida: string;
  cupos: number;
  esMio: boolean;
  /** Las recibidas si el viaje es propio; si no, la enviada. */
  solicitudes: SolicitudCupo[];
}

export const compartirSchema = z.strictObject({ minutos: z.number().int().min(10).max(180) });
export const abrirCompartidoSchema = z.strictObject({
  invitacion: z.string().regex(/^[\w-]{43}$/),
});
/** Ubicación cifrada en el navegador: el servidor no puede leerla. */
export const ubicacionCifradaSchema = z.strictObject({
  cifrado: z.string().regex(/^[\w-]{40,400}$/),
});

export interface Compartido {
  id: string;
  claveDueno: string;
  invitacion: string;
  expiraEn: string;
}
export interface UbicacionCompartida {
  cifrado: string | null;
  actualizadoEn: string | null;
  expiraEn: string;
}

export type Linea = [lon: number, lat: number][];

export interface Caminata {
  modo: 'caminar';
  metros: number;
  minutos: number;
  linea: Linea;
}
export interface TramoBus {
  modo: 'bus';
  ruta: string;
  sentido: 'ida' | 'vuelta';
  /** Calle o lugar del decreto por donde va el bus al subir y al bajar. */
  subida: string;
  bajada: string;
  esperaMin: number;
  metros: number;
  minutos: number;
  linea: Linea;
}
export interface OpcionViaje {
  minutos: number;
  metrosCaminando: number;
  tramos: (Caminata | TramoBus)[];
}
export interface Plan {
  servicio: 'normal' | 'baja-frecuencia' | 'sin-servicio';
  /** Por cada bus que se tome. */
  pasaje: number;
  /** Hasta qué distancia de una ruta hubo que buscar. */
  radioM: number;
  opciones: OpcionViaje[];
}
export interface CotizacionTaxi {
  metros: number;
  linea: Linea;
  minimo: number;
  maximo: number;
  recargos: { concepto: string; valor: number }[];
}
