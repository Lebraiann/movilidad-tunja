import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { decretoSchema } from '@movilidad/datos/decreto';
import type { BaseDatos } from './base-datos.ts';
import { DATA } from './carpeta-datos.ts';

/** Cámbiala si cambia el SQL de abajo, para que se vuelva a cargar. */
const VERSION = 1;

interface Trazado {
  properties: {
    codigo: string;
    sentido: string;
    aceptada: boolean;
    distanciaKm: number;
    pasos: { nombre: string; metros: number }[];
  };
  geometry: object;
}

const medio = ([min, max]: [number, number]) => (min + max) / 2;

/** Carga rutas y límite si los archivos cambiaron. Todo o nada, en una transacción. */
export async function cargarDatos(base: BaseDatos): Promise<void> {
  const leer = (archivo: string) => readFile(new URL(archivo, DATA), 'utf8');
  const decreto = await leer('decreto/rutas.json');
  const trazados = await leer('trazados/trazados.geojson');
  const limite = await leer('ciudad/limite.geojson');
  const huella = createHash('sha256')
    .update([VERSION, decreto, trazados, limite].join('\n'))
    .digest('hex');
  const { rutas } = decretoSchema.parse(JSON.parse(decreto));
  const aceptados = (JSON.parse(trazados).features as Trazado[]).filter(
    (t) => t.properties.aceptada,
  );

  await base.comoDueno(async (q) => {
    if ((await q.consultar('select from carga where huella = $1', [huella])).length > 0) return;
    await q.consultar('truncate carga, zona, trazados, puntos, transbordos');

    for (const { properties: p, geometry } of aceptados) {
      const ruta = rutas.find((r) => r.codigo === p.codigo)!;
      const kmTotales = aceptados
        .filter((t) => t.properties.codigo === p.codigo)
        .reduce((suma, t) => suma + t.properties.distanciaKm, 0);
      await q.consultar(
        `insert into trazados
           select $1, $2, $3, $4, ST_Length(g::geography), $5::jsonb, g
           from ST_SetSRID(ST_GeomFromGeoJSON($6), 4326) g`,
        [
          p.codigo,
          p.sentido,
          medio(ruta.frecuenciaMin),
          (kmTotales * 1000) / medio(ruta.recorridoMin),
          JSON.stringify(p.pasos.map(({ nombre, metros }) => ({ nombre, metros }))),
          JSON.stringify(geometry),
        ],
      );
    }

    // No hay paradas oficiales: se puede subir en cualquier punto, cada 50 m.
    await q.consultar(
      `insert into puntos
         select codigo, sentido, metros * i / n,
                ST_Transform(ST_LineInterpolatePoint(geom, i::float8 / n), 32618)
         from (select *, ceil(metros / 50)::int n from trazados) t, generate_series(0, n) i`,
    );
    await q.consultar('analyze puntos');
    await q.consultar(
      `insert into transbordos
         select distinct on (a.codigo, a.sentido, a.metros, b.codigo, b.sentido)
                a.codigo, a.sentido, a.metros, b.codigo, b.sentido, b.metros,
                ST_Distance(a.geom, b.geom)
         from (select *, row_number() over (partition by codigo, sentido order by metros) n
               from puntos) a
         join puntos b on b.codigo <> a.codigo and ST_DWithin(a.geom, b.geom, 120)
         where a.n % 4 = 0
         order by a.codigo, a.sentido, a.metros, b.codigo, b.sentido, ST_Distance(a.geom, b.geom)`,
    );
    await q.consultar('analyze transbordos');
    await q.consultar('insert into zona values (ST_SetSRID(ST_GeomFromGeoJSON($1), 4326))', [
      JSON.stringify(JSON.parse(limite).geometry),
    ]);
    await q.consultar('insert into carga values ($1)', [huella]);
  });
}
