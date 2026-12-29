import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  centroDeGeohash,
  cupoNuevoSchema,
  geohash,
  type Cupo,
  type SolicitudCupo,
  type Universidad,
} from '@movilidad/shared';
import type { z } from 'zod';
import { BaseDatos, SISTEMA, type Contexto } from '../base/base-datos.ts';
import { TiempoReal } from '../comun/tiempo-real.ts';

const MAX_DIAS = 7;
const MAX_VIAJES_ACTIVOS = 5;

interface Fila {
  id: string;
  conductor: string;
  nombre: string;
  correo: string;
  universidad: Universidad;
  hacia_universidad: boolean;
  celda: string;
  salida: Date;
  cupos: number;
}
interface FilaSolicitud {
  id: string;
  viaje: string;
  estado: SolicitudCupo['estado'];
  pasajero: string;
  nombre: string;
  correo: string;
}

@Injectable()
export class Carpool {
  constructor(
    @Inject(BaseDatos) private readonly base: BaseDatos,
    @Inject(TiempoReal) private readonly tiempoReal: TiempoReal,
  ) {}

  async listar(quien: Contexto): Promise<Cupo[]> {
    // Primero lo que las políticas de fila le dejan ver; después, los nombres de esas personas.
    const { viajes, solicitudes } = await this.base.como(quien, async (q) => ({
      viajes: await q.consultar<Omit<Fila, 'nombre' | 'correo'>>(
        'select * from viajes where salida > now() order by salida limit 100',
      ),
      solicitudes: await q.consultar<Omit<FilaSolicitud, 'nombre' | 'correo'>>(
        'select * from solicitudes',
      ),
    }));
    const ids = [...viajes.map((v) => v.conductor), ...solicitudes.map((s) => s.pasajero)];
    const personas = await this.base.como(SISTEMA, (q) =>
      q.consultar<{ id: string; nombre: string; correo: string }>(
        'select id, nombre, correo from usuarios where id = any($1::uuid[])',
        [ids],
      ),
    );
    const persona = new Map(personas.map((p) => [p.id, p]));

    return viajes.map((viaje) => {
      const esMio = viaje.conductor === quien.usuario;
      return {
        id: viaje.id,
        conductor: persona.get(viaje.conductor)?.nombre ?? '',
        universidad: viaje.universidad,
        haciaUniversidad: viaje.hacia_universidad,
        punto: centroDeGeohash(viaje.celda),
        salida: viaje.salida.toISOString(),
        cupos: viaje.cupos,
        esMio,
        solicitudes: solicitudes
          .filter((s) => s.viaje === viaje.id)
          .map(({ id, estado, pasajero }) => {
            const otra = persona.get(esMio ? pasajero : viaje.conductor);
            return {
              id,
              estado,
              nombre: otra?.nombre ?? '',
              contacto: estado === 'aceptada' ? (otra?.correo ?? null) : null,
            };
          }),
      };
    });
  }

  async publicar(quien: Contexto, viaje: z.output<typeof cupoNuevoSchema>): Promise<void> {
    const salida = new Date(viaje.salida);
    const faltanMs = salida.getTime() - Date.now();
    if (faltanMs <= 0 || faltanMs > MAX_DIAS * 24 * 3600 * 1000)
      throw new BadRequestException(`La salida debe ser en los próximos ${MAX_DIAS} días`);
    await this.base.como(quien, async (q) => {
      const [fila] = await q.consultar<{ dentro: boolean; activos: number }>(
        `select en_zona($1, $2) dentro,
                (select count(*)::int from viajes where conductor = $3 and salida > now()) activos`,
        [viaje.punto.lon, viaje.punto.lat, quien.usuario],
      );
      if (!fila?.dentro) throw new UnprocessableEntityException('El punto está fuera de Tunja');
      if (fila.activos >= MAX_VIAJES_ACTIVOS)
        throw new ConflictException(`Puedes tener hasta ${MAX_VIAJES_ACTIVOS} viajes publicados`);
      await q.consultar(
        `insert into viajes (conductor, universidad, hacia_universidad, celda, salida, cupos)
         values ($1, $2, $3, $4, $5, $6)`,
        [
          quien.usuario,
          viaje.universidad,
          viaje.haciaUniversidad,
          geohash(viaje.punto.lat, viaje.punto.lon),
          salida.toISOString(),
          viaje.cupos,
        ],
      );
    });
    this.tiempoReal.cupoNuevo(viaje.universidad);
  }

  async pedir(quien: Contexto, viaje: string): Promise<void> {
    const conductor = await this.base.como(quien, async (q) => {
      const [fila] = await q.consultar<{ conductor: string; cupos: number }>(
        'select conductor, cupos from viajes where id = $1 and salida > now()',
        [viaje],
      );
      if (!fila) throw new NotFoundException('Este viaje ya no está disponible');
      if (fila.conductor === quien.usuario) throw new ForbiddenException('Este viaje es tuyo');
      if (fila.cupos === 0) throw new ConflictException('Ya no quedan cupos');
      const nuevas = await q.consultar(
        `insert into solicitudes (viaje, pasajero) values ($1, $2)
         on conflict do nothing returning id`,
        [viaje, quien.usuario],
      );
      if (nuevas.length === 0) throw new ConflictException('Ya pediste cupo en este viaje');
      return fila.conductor;
    });
    this.tiempoReal.cupoActualizado(conductor);
  }

  async responder(quien: Contexto, solicitud: string, aceptar: boolean): Promise<void> {
    const pasajero = await this.base.como(quien, async (q) => {
      const [fila] = await q.consultar<{ viaje: string; pasajero: string }>(
        `update solicitudes s set estado = $2
         where id = $1 and estado = 'pendiente'
           and exists (select from viajes v where v.id = s.viaje and v.conductor = $3)
         returning viaje, pasajero`,
        [solicitud, aceptar ? 'aceptada' : 'rechazada', quien.usuario],
      );
      if (!fila) throw new NotFoundException('Esta solicitud ya no está pendiente');
      if (aceptar) {
        const conCupo = await q.consultar(
          'update viajes set cupos = cupos - 1 where id = $1 and cupos > 0 returning id',
          [fila.viaje],
        );
        // Al fallar se deshace toda la transacción, incluida la solicitud aceptada.
        if (conCupo.length === 0) throw new ConflictException('Ya no quedan cupos');
      }
      return fila.pasajero;
    });
    this.tiempoReal.cupoActualizado(pasajero);
  }

  async cancelar(quien: Contexto, viaje: string): Promise<void> {
    const pasajeros = await this.base.como(quien, async (q) => {
      const solicitudes = await q.consultar<{ pasajero: string }>(
        'select pasajero from solicitudes where viaje = $1',
        [viaje],
      );
      const borrados = await q.consultar(
        'delete from viajes where id = $1 and conductor = $2 returning id',
        [viaje, quien.usuario],
      );
      if (borrados.length === 0)
        throw new NotFoundException('Este viaje no es tuyo o ya no existe');
      return solicitudes;
    });
    for (const { pasajero } of pasajeros) this.tiempoReal.cupoActualizado(pasajero);
  }
}
