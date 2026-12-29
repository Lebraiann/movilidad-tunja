import { mkdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { postgis } from '@electric-sql/pglite-postgis';
import type { Rol } from '@movilidad/shared';
import pg from 'pg';
import type { Config } from '../config.ts';
import { ESQUEMA, RUTA_DE_BUSQUEDA } from './esquema.ts';

export interface Consultor {
  consultar<T extends object = Record<string, unknown>>(
    sql: string,
    parametros?: unknown[],
  ): Promise<T[]>;
}

export interface Contexto {
  /** `sistema` es para lo que la aplicación hace por su cuenta, como iniciar sesión. */
  rol: Rol | 'anonimo' | 'sistema';
  usuario?: string;
}
export const SISTEMA: Contexto = { rol: 'sistema' };

interface Motor {
  transaccion<T>(tarea: (consultor: Consultor) => Promise<T>): Promise<T>;
  ejecutar(sql: string): Promise<void>;
  cerrar(): Promise<void>;
}

async function motorEmbebido(carpeta: string): Promise<Motor> {
  if (carpeta) await mkdir(carpeta, { recursive: true });
  const base = await PGlite.create({
    ...(carpeta && { dataDir: carpeta }),
    extensions: { postgis },
  });
  return {
    transaccion: <T>(tarea: (consultor: Consultor) => Promise<T>) =>
      base.transaction((tx) =>
        tarea({
          consultar: async <F extends object>(sql: string, parametros?: unknown[]) =>
            (await tx.query<F>(sql, parametros)).rows,
        }),
      ) as Promise<T>,
    ejecutar: async (sql) => void (await base.exec(sql)),
    cerrar: () => base.close(),
  };
}

type Conexion = Pick<Config, 'baseUrl' | 'baseLocal' | 'baseCa' | 'baseTls'>;

function motorPostgres({ baseUrl, baseCa, baseTls }: Conexion): Motor {
  const grupo = new pg.Pool({
    connectionString: baseUrl,
    max: 10,
    ...((baseCa || baseTls) && { ssl: { rejectUnauthorized: true, ca: baseCa } }),
  });
  grupo.on('error', (error) => console.error('Conexión perdida con PostgreSQL:', error.message));
  return {
    async transaccion(tarea) {
      const cliente = await grupo.connect();
      try {
        await cliente.query('begin');
        const resultado = await tarea({
          consultar: async <F extends object>(sql: string, parametros?: unknown[]) =>
            (await cliente.query(sql, parametros)).rows as F[],
        });
        await cliente.query('commit');
        return resultado;
      } catch (error) {
        await cliente.query('rollback').catch(() => undefined);
        throw error;
      } finally {
        cliente.release();
      }
    },
    ejecutar: async (sql) => void (await grupo.query(sql)),
    cerrar: () => grupo.end(),
  };
}

export class BaseDatos {
  private constructor(private readonly motor: Motor) {}

  static async abrir(conexion: Conexion) {
    const motor = conexion.baseUrl
      ? motorPostgres(conexion)
      : await motorEmbebido(conexion.baseLocal);
    await motor.ejecutar(ESQUEMA);
    return new BaseDatos(motor);
  }

  /** Transacción con los permisos de fila de quien hace la petición. */
  como<T>(contexto: Contexto, tarea: (consultor: Consultor) => Promise<T>): Promise<T> {
    return this.motor.transaccion(async (consultor) => {
      await consultor.consultar(RUTA_DE_BUSQUEDA);
      await consultor.consultar('set local role movilidad_app');
      await consultor.consultar(
        `select set_config('app.rol', $1, true), set_config('app.usuario', $2, true)`,
        [contexto.rol, contexto.usuario ?? ''],
      );
      return tarea(consultor);
    });
  }

  /** Como dueño del esquema. Solo para cargar datos al arrancar. */
  comoDueno<T>(tarea: (consultor: Consultor) => Promise<T>): Promise<T> {
    return this.motor.transaccion(async (consultor) => {
      await consultor.consultar(RUTA_DE_BUSQUEDA);
      return tarea(consultor);
    });
  }

  onModuleDestroy() {
    return this.motor.cerrar();
  }
}
