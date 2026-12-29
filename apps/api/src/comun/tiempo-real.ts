import type { Server as ServidorHttp } from 'node:http';
import { Inject, Injectable } from '@nestjs/common';
import type { Reporte, Universidad } from '@movilidad/shared';
import * as cookie from 'cookie';
import { Server } from 'socket.io';
import { CONFIG, type Config } from '../config.ts';
import { vieneDeLaWeb } from './origen-web.ts';
import { COOKIE_ACCESO, Tokens } from './tokens.ts';

interface Eventos {
  reporte: (reporte: Reporte) => void;
  'reporte-retirado': (id: string) => void;
  'cupo-nuevo': (universidad: Universidad) => void;
  /** Cambió algo en los viajes compartidos propios. */
  'cupo-actualizado': () => void;
}

const MAX_CONEXIONES = 2000;

/** Solo envía. Lo que cambia datos pasa por la API, con sus validaciones y límites. */
@Injectable()
export class TiempoReal {
  private servidor: Server<Record<string, never>, Eventos> | undefined;

  constructor(
    @Inject(CONFIG) private readonly config: Config,
    @Inject(Tokens) private readonly tokens: Tokens,
  ) {}

  conectar(http: ServidorHttp): void {
    const servidor = new Server<Record<string, never>, Eventos>(http, {
      path: '/api/tiempo-real',
      // Next quita la barra final con una redirección.
      addTrailingSlash: false,
      serveClient: false,
      maxHttpBufferSize: 1024,
      allowRequest: ({ headers }, responder) =>
        responder(
          null,
          (!this.config.claveProxy || vieneDeLaWeb(headers, this.config.claveProxy)) &&
            (!headers.origin || this.config.origenes.includes(headers.origin)) &&
            servidor.engine.clientsCount < MAX_CONEXIONES,
        ),
    });
    servidor.on('connection', async (cliente) => {
      const cookies = cookie.parse(cliente.handshake.headers.cookie ?? '');
      const sesion = await this.tokens.leerAcceso(cookies[COOKIE_ACCESO]);
      if (!sesion) return;
      await cliente.join(`usuario:${sesion.usuario}`);
      if (sesion.rol === 'conductor_verificado' || sesion.rol === 'admin')
        await cliente.join('universitarios');
    });
    this.servidor = servidor;
  }

  reporte(reporte: Reporte) {
    this.servidor?.emit('reporte', reporte);
  }
  reporteRetirado(id: string) {
    this.servidor?.emit('reporte-retirado', id);
  }
  cupoNuevo(universidad: Universidad) {
    this.servidor?.to('universitarios').emit('cupo-nuevo', universidad);
  }
  cupoActualizado(usuario: string) {
    this.servidor?.to(`usuario:${usuario}`).emit('cupo-actualizado');
  }

  async onModuleDestroy() {
    await this.servidor?.close();
  }
}
