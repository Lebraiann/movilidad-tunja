import type { AddressInfo } from 'node:net';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { crearAplicacion } from '../src/aplicacion.ts';
import { leerConfig } from '../src/config.ts';

export const ORIGEN = 'http://localhost:3000';
export const CLAVE = 'una clave larga de prueba';

export interface Servidor {
  app: NestExpressApplication;
  url: string;
}

export async function levantar(entorno: Record<string, string> = {}): Promise<Servidor> {
  const app = await crearAplicacion(
    leerConfig({
      BASE_LOCAL: '',
      ORIGENES: ORIGEN,
      // En integración continua las mismas pruebas corren contra PostgreSQL y Redis.
      DATABASE_URL: process.env['PRUEBAS_DATABASE_URL'],
      REDIS_URL: process.env['PRUEBAS_REDIS_URL'],
      ...entorno,
    }),
  );
  await app.listen(0, '127.0.0.1');
  const { port } = app.getHttpServer().address() as AddressInfo;
  return { app, url: `http://127.0.0.1:${port}/api` };
}

let ultimaIp = 0;

/** Navegador mínimo: guarda cookies y envía el origen. Cada uno usa su propia IP. */
export class Cliente {
  readonly cookies = new Map<string, string>();
  readonly ip = `10.0.${Math.floor(++ultimaIp / 250)}.${ultimaIp % 250}`;

  constructor(private readonly url: string) {}

  async pedir(metodo: string, ruta: string, cuerpo?: unknown, encabezados = {}) {
    const respuesta = await fetch(this.url + ruta, {
      method: metodo,
      headers: {
        Origin: ORIGEN,
        'X-Forwarded-For': this.ip,
        Cookie: [...this.cookies].map((par) => par.join('=')).join('; '),
        ...(cuerpo !== undefined && { 'Content-Type': 'application/json' }),
        ...encabezados,
      },
      ...(cuerpo !== undefined && { body: JSON.stringify(cuerpo) }),
    });
    for (const cookie of respuesta.headers.getSetCookie()) {
      const [par = ''] = cookie.split(';');
      const [nombre = '', valor = ''] = par.split('=');
      if (valor) this.cookies.set(nombre, valor);
      else this.cookies.delete(nombre);
    }
    const texto = await respuesta.text();
    return {
      estado: respuesta.status,
      encabezados: respuesta.headers,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- cada prueba revisa la forma
      datos: (texto.startsWith('{') || texto.startsWith('[') ? JSON.parse(texto) : texto) as any,
    };
  }

  async codigo(correo: string): Promise<string> {
    const { datos } = await this.pedir('POST', '/cuenta/buzon-demo', { correo });
    return /\d{6}/.exec(datos.asunto)?.[0] ?? '';
  }

  async registrarse(correo: string): Promise<this> {
    await this.pedir('POST', '/cuenta/registro', { nombre: 'Prueba', correo, clave: CLAVE });
    const codigo = await this.codigo(correo);
    const { estado } = await this.pedir('POST', '/cuenta/verificar', { correo, codigo });
    if (estado !== 204) throw new Error(`No se pudo verificar ${correo}: ${estado}`);
    return this;
  }
}
