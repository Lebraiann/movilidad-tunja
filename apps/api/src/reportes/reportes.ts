import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  centroDeGeohash,
  geohash,
  type Punto,
  type Reporte,
  type TipoReporte,
} from '@movilidad/shared';
import { BaseDatos, SISTEMA, type Consultor, type Contexto } from '../base/base-datos.ts';
import { TiempoReal } from '../comun/tiempo-real.ts';

const VIDA_MIN = 20;
/** Los votos a favor alargan la vida de un reporte, hasta este total. */
const VIDA_MAXIMA_MIN = 60;
const EXTRA_POR_VOTO_MIN = 5;
/** Con esta diferencia de votos en contra, el reporte se retira. */
const RECHAZO = 3;
const REPUTACION_MINIMA = -5;
const LIMPIEZA_MS = 60_000;

interface Fila {
  id: string;
  tipo: TipoReporte;
  ruta: string | null;
  celda: string;
  creado_en: Date;
  expira_en: Date;
  a_favor: number;
  en_contra: number;
}

const SELECCION = `
  select r.id, tipo, ruta, celda, creado_en, expira_en,
         count(*) filter (where v.vale)::int a_favor,
         count(*) filter (where not v.vale)::int en_contra
  from reportes r left join votos v on v.reporte = r.id`;

const aReporte = (fila: Fila): Reporte => ({
  id: fila.id,
  tipo: fila.tipo,
  ruta: fila.ruta,
  punto: centroDeGeohash(fila.celda),
  creadoEn: fila.creado_en.toISOString(),
  expiraEn: fila.expira_en.toISOString(),
  aFavor: fila.a_favor,
  enContra: fila.en_contra,
});

@Injectable()
export class Reportes {
  private limpieza: NodeJS.Timeout | undefined;

  constructor(
    @Inject(BaseDatos) private readonly base: BaseDatos,
    @Inject(TiempoReal) private readonly tiempoReal: TiempoReal,
  ) {}

  onApplicationBootstrap() {
    this.limpieza = setInterval(() => {
      this.limpiar().catch((error: Error) => console.error('Limpieza:', error.message));
    }, LIMPIEZA_MS);
    this.limpieza.unref();
  }
  onModuleDestroy() {
    clearInterval(this.limpieza);
  }

  /** Nada queda como historial: lo vencido se borra. */
  async limpiar(): Promise<void> {
    await this.base.como(SISTEMA, async (q) => {
      await q.consultar('delete from reportes where expira_en <= now()');
      await q.consultar('delete from compartidos where expira_en <= now()');
      await q.consultar(`delete from viajes where salida < now() - interval '2 hours'`);
      await q.consultar('delete from codigos where expira_en <= now()');
      await q.consultar(
        `delete from usuarios where not verificado and creado_en < now() - interval '1 day'`,
      );
    });
  }

  async listar(quien: Contexto): Promise<Reporte[]> {
    const filas = await this.base.como(quien, (q) =>
      q.consultar<Fila>(
        `${SELECCION} where expira_en > now() group by r.id order by creado_en desc limit 300`,
      ),
    );
    return filas.map(aReporte);
  }

  async crear(
    quien: Contexto,
    { tipo, punto, ruta }: { tipo: TipoReporte; punto: Punto; ruta?: string | undefined },
  ): Promise<Reporte> {
    const reporte = await this.base.como(quien, async (q) => {
      const [{ dentro, reputacion } = { dentro: false, reputacion: 0 }] = await q.consultar<{
        dentro: boolean;
        reputacion: number;
      }>(`select en_zona($1, $2) dentro, reputacion from usuarios where id = $3`, [
        punto.lon,
        punto.lat,
        quien.usuario,
      ]);
      if (!dentro) throw new UnprocessableEntityException('El punto está fuera de Tunja');
      if (reputacion <= REPUTACION_MINIMA)
        throw new ForbiddenException('Varios de tus reportes fueron rechazados por la comunidad');

      // Se guarda la celda, nunca el punto exacto.
      const [fila] = await q.consultar<Fila>(
        `insert into reportes (autor, tipo, ruta, celda, expira_en)
         values ($1, $2, $3, $4, now() + make_interval(mins => ${VIDA_MIN}))
         on conflict (autor, tipo, celda) do nothing
         returning id, tipo, ruta, celda, creado_en, expira_en, 0 a_favor, 0 en_contra`,
        [quien.usuario, tipo, ruta ?? null, geohash(punto.lat, punto.lon)],
      );
      if (!fila) throw new ConflictException('Ya reportaste esto aquí hace poco');
      return aReporte(fila);
    });
    this.tiempoReal.reporte(reporte);
    return reporte;
  }

  async votar(quien: Contexto, id: string, vale: boolean): Promise<void> {
    await this.base.como(quien, async (q) => {
      const [reporte] = await q.consultar<{ autor: string }>(
        'select autor from reportes where id = $1',
        [id],
      );
      if (!reporte) throw new NotFoundException('Este reporte ya venció');
      if (reporte.autor === quien.usuario)
        throw new ForbiddenException('No puedes votar tu propio reporte');
      const nuevos = await q.consultar(
        `insert into votos (reporte, usuario, vale) values ($1, $2, $3)
         on conflict do nothing returning vale`,
        [id, quien.usuario, vale],
      );
      if (nuevos.length === 0) throw new ConflictException('Ya votaste este reporte');
    });

    // Quien vota no puede tocar el reporte ni la reputación de otro: lo hace el sistema.
    const actualizado = await this.base.como(SISTEMA, (q) => this.aplicarVoto(q, id, vale));
    if (actualizado) this.tiempoReal.reporte(actualizado);
    else this.tiempoReal.reporteRetirado(id);
  }

  async retirar(quien: Contexto, id: string): Promise<void> {
    // Las políticas de fila solo dejan borrar al autor, a moderadores y a administradores.
    const borrados = await this.base.como(quien, (q) =>
      q.consultar('delete from reportes where id = $1 returning id', [id]),
    );
    if (borrados.length === 0) throw new NotFoundException('No puedes retirar este reporte');
    this.tiempoReal.reporteRetirado(id);
  }

  private async aplicarVoto(q: Consultor, id: string, vale: boolean): Promise<Reporte | undefined> {
    await q.consultar(
      `update usuarios set reputacion = reputacion + $2
       where id = (select autor from reportes where id = $1)`,
      [id, vale ? 1 : -1],
    );
    if (vale) {
      await q.consultar(
        `update reportes
         set expira_en = least(expira_en + make_interval(mins => ${EXTRA_POR_VOTO_MIN}),
                               creado_en + make_interval(mins => ${VIDA_MAXIMA_MIN}))
         where id = $1`,
        [id],
      );
    }
    const [fila] = await q.consultar<Fila>(`${SELECCION} where r.id = $1 group by r.id`, [id]);
    if (fila && fila.en_contra - fila.a_favor < RECHAZO) return aReporte(fila);
    await q.consultar('delete from reportes where id = $1', [id]);
    return undefined;
  }
}
