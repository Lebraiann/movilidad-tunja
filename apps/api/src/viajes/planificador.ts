import { Inject, Injectable } from '@nestjs/common';
import {
  estadoServicio,
  tarifaBus,
  type Caminata,
  type Linea,
  type OpcionViaje,
  type Plan,
  type Punto,
  type TramoBus,
} from '@movilidad/shared';
import { BaseDatos, type Consultor } from '../base/base-datos.ts';
import { Calles, metrosEntre } from './calles.ts';

const METROS_A_PIE_POR_MIN = 75;
/** Caminar por calles es más largo que en línea recta. */
const RODEO = 1.3;
/** Se empieza por lo que se camina con gusto y se amplía solo si no hay rutas. */
const RADIOS_M = [300, 600, 1000];
/** Bajo esta distancia, ir a pie también es una opción. */
const MAX_SOLO_A_PIE_M = 2000;
const MAX_DIRECTAS = 3;
const MAX_CON_TRANSBORDO = 2;

interface Trayecto {
  codigo: string;
  sentido: 'ida' | 'vuelta';
  desde: number;
  hasta: number;
}
interface Candidata {
  total: number;
  buses: Trayecto[];
}

const DIRECTAS = `
  with o as (select codigo, sentido, metros, ST_Distance(geom, $1::geometry) a_pie
             from puntos where ST_DWithin(geom, $1::geometry, $3)),
       f as (select codigo, sentido, metros, ST_Distance(geom, $2::geometry) a_pie
             from puntos where ST_DWithin(geom, $2::geometry, $3)),
       pares as (
         select o.codigo, o.sentido, o.metros desde, f.metros hasta,
                (o.a_pie + f.a_pie) * $4 + t.frecuencia_min / 2
                  + (f.metros - o.metros) / t.metros_por_min total
         from o join f using (codigo, sentido) join trazados t using (codigo, sentido)
         where f.metros > o.metros + 150),
       mejores as (select distinct on (codigo) * from pares order by codigo, total)
  select * from mejores order by total limit ${MAX_DIRECTAS}`;

// Una ruta puede pasar varias veces cerca: se guarda el mejor punto de cada kilómetro.
const TRANSBORDOS = `
  with o as (select distinct on (codigo, sentido, floor(metros / 1000))
                    codigo, sentido, metros, ST_Distance(geom, $1::geometry) a_pie
             from puntos where ST_DWithin(geom, $1::geometry, $3)
             order by codigo, sentido, floor(metros / 1000), a_pie),
       f as (select distinct on (codigo, sentido, floor(metros / 1000))
                    codigo, sentido, metros, ST_Distance(geom, $2::geometry) a_pie
             from puntos where ST_DWithin(geom, $2::geometry, $3)
             order by codigo, sentido, floor(metros / 1000), a_pie),
       pares as (
         select o.codigo codigo1, o.sentido sentido1, o.metros desde1, x.metros1 hasta1,
                f.codigo codigo2, f.sentido sentido2, x.metros2 desde2, f.metros hasta2,
                (o.a_pie + x.a_pie + f.a_pie) * $4
                  + (t1.frecuencia_min + t2.frecuencia_min) / 2
                  + (x.metros1 - o.metros) / t1.metros_por_min
                  + (f.metros - x.metros2) / t2.metros_por_min total
         from o
         join transbordos x on x.codigo1 = o.codigo and x.sentido1 = o.sentido
                           and x.metros1 > o.metros + 150
         join f on f.codigo = x.codigo2 and f.sentido = x.sentido2 and f.metros > x.metros2 + 150
         join trazados t1 on t1.codigo = o.codigo and t1.sentido = o.sentido
         join trazados t2 on t2.codigo = f.codigo and t2.sentido = f.sentido),
       mejores as (select distinct on (codigo1, codigo2) * from pares
                   order by codigo1, codigo2, total)
  select * from mejores order by total limit 10`;

const TRAMO = `
  select t.metros largo, t.frecuencia_min frecuencia, t.metros_por_min velocidad, t.pasos,
         ST_AsGeoJSON(ST_LineSubstring(t.geom, $3::float8 / t.metros, least(1, $4::float8 / t.metros)))
           linea
  from trazados t where codigo = $1 and sentido = $2`;

const aPunto = ([lon, lat]: Linea[number]): Punto => ({ lon, lat });

@Injectable()
export class Planificador {
  constructor(
    @Inject(BaseDatos) private readonly base: BaseDatos,
    @Inject(Calles) private readonly calles: Calles,
  ) {}

  /** Origen y destino solo viven en memoria durante la consulta: no se guardan ni se registran. */
  async planear(origen: Punto, destino: Punto, salida: Date): Promise<Plan> {
    let radioM = RADIOS_M[0]!;
    const opciones = await this.base.como({ rol: 'anonimo' }, async (q) => {
      let candidatas: Candidata[] = [];
      for (radioM of RADIOS_M) {
        candidatas = await this.buscar(q, origen, destino, radioM);
        // Con una sola opción vale la pena mirar si caminando un poco más hay otra mejor.
        if (candidatas.length > 1) break;
      }
      const armadas: OpcionViaje[] = [];
      for (const { buses } of candidatas) armadas.push(await this.armar(q, origen, destino, buses));
      return armadas;
    });

    if (metrosEntre(origen, destino) * RODEO <= MAX_SOLO_A_PIE_M) {
      const tramo = this.caminar(origen, destino);
      opciones.push({ minutos: tramo.minutos, metrosCaminando: tramo.metros, tramos: [tramo] });
    }
    return {
      servicio: estadoServicio(salida),
      pasaje: tarifaBus(salida),
      radioM,
      opciones: opciones.sort((a, b) => a.minutos - b.minutos),
    };
  }

  private async buscar(q: Consultor, origen: Punto, destino: Punto, radio: number) {
    const [extremos] = await q.consultar<{ o: string; d: string }>(
      `select ST_Transform(ST_SetSRID(ST_MakePoint($1, $2), 4326), 32618) o,
              ST_Transform(ST_SetSRID(ST_MakePoint($3, $4), 4326), 32618) d`,
      [origen.lon, origen.lat, destino.lon, destino.lat],
    );
    const parametros = [extremos!.o, extremos!.d, radio, RODEO / METROS_A_PIE_POR_MIN];
    const directas = (await q.consultar<Trayecto & { total: number }>(DIRECTAS, parametros)).map(
      ({ total, ...bus }): Candidata => ({ total, buses: [bus] }),
    );
    const mejorDirecta = directas[0]?.total ?? Infinity;
    const conDirecta = new Set(directas.map(({ buses }) => buses[0]!.codigo));
    const conTransbordo = (
      await q.consultar<{
        codigo1: string;
        sentido1: Trayecto['sentido'];
        desde1: number;
        hasta1: number;
        codigo2: string;
        sentido2: Trayecto['sentido'];
        desde2: number;
        hasta2: number;
        total: number;
      }>(TRANSBORDOS, parametros)
    )
      // Cambiar de bus solo se justifica si ahorra tiempo, y si ninguna de las dos basta sola.
      .filter(
        (t) =>
          t.total < mejorDirecta - 5 && !conDirecta.has(t.codigo1) && !conDirecta.has(t.codigo2),
      )
      .slice(0, MAX_CON_TRANSBORDO)
      .map((t): Candidata => ({
        total: t.total,
        buses: [
          { codigo: t.codigo1, sentido: t.sentido1, desde: t.desde1, hasta: t.hasta1 },
          { codigo: t.codigo2, sentido: t.sentido2, desde: t.desde2, hasta: t.hasta2 },
        ],
      }));
    return [...directas, ...conTransbordo];
  }

  private async armar(q: Consultor, origen: Punto, destino: Punto, buses: Trayecto[]) {
    const tramos: OpcionViaje['tramos'] = [];
    let aqui = origen;
    for (const bus of buses) {
      const tramo = await this.enBus(q, bus);
      tramos.push(this.caminar(aqui, aPunto(tramo.linea[0]!)), tramo);
      aqui = aPunto(tramo.linea.at(-1)!);
    }
    tramos.push(this.caminar(aqui, destino));

    const visibles = tramos.filter((t) => t.modo === 'bus' || t.metros >= 20);
    return {
      tramos: visibles,
      minutos: visibles.reduce(
        (suma, t) => suma + t.minutos + (t.modo === 'bus' ? t.esperaMin : 0),
        0,
      ),
      metrosCaminando: visibles.reduce((suma, t) => suma + (t.modo === 'bus' ? 0 : t.metros), 0),
    };
  }

  private async enBus(
    q: Consultor,
    { codigo, sentido, desde, hasta }: Trayecto,
  ): Promise<TramoBus> {
    const [fila] = await q.consultar<{
      frecuencia: number;
      velocidad: number;
      pasos: { nombre: string; metros: number }[];
      linea: string;
    }>(TRAMO, [codigo, sentido, desde, hasta]);
    if (!fila) throw new Error(`Sin trazado: ${codigo} ${sentido}`);
    const calleEn = (metros: number) =>
      (fila.pasos.findLast((p) => p.metros <= metros) ?? fila.pasos[0])!.nombre;
    return {
      modo: 'bus',
      ruta: codigo,
      sentido,
      subida: calleEn(desde),
      bajada: calleEn(hasta),
      esperaMin: Math.round(fila.frecuencia / 2),
      metros: Math.round(hasta - desde),
      minutos: Math.max(1, Math.round((hasta - desde) / fila.velocidad)),
      linea: JSON.parse(fila.linea).coordinates,
    };
  }

  private caminar(desde: Punto, hasta: Punto): Caminata {
    const recto = metrosEntre(desde, hasta);
    const camino = this.calles.camino(desde, hasta, true);
    // Si el mapa no conoce un paso peatonal, el rodeo por calles no representa la caminata.
    const { metros, linea } =
      camino && camino.metros < recto * 2.5 + 100
        ? camino
        : {
            metros: recto * RODEO,
            linea: [desde, hasta].map((p): [number, number] => [p.lon, p.lat]),
          };
    return {
      modo: 'caminar',
      metros: Math.round(metros),
      minutos: Math.max(1, Math.round(metros / METROS_A_PIE_POR_MIN)),
      linea,
    };
  }
}
