import { Controller, Get, Header, Inject } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BaseDatos } from './base/base-datos.ts';
import { Documentar } from './comun/documentar.ts';
import { Publico } from './comun/guardia.ts';

@ApiTags('Rutas')
@Controller()
@Publico()
export class RutasController {
  constructor(@Inject(BaseDatos) private readonly base: BaseDatos) {}

  @Get('rutas')
  @Header('Cache-Control', 'public, max-age=3600')
  @Documentar('Rutas y recorridos estimados, en GeoJSON')
  async listar() {
    const [fila] = await this.base.como({ rol: 'anonimo' }, (q) =>
      q.consultar<{ geojson: object }>(
        `select json_build_object('type', 'FeatureCollection', 'features', json_agg(
           json_build_object(
             'type', 'Feature',
             'properties', json_build_object('codigo', codigo, 'sentido', sentido,
               'frecuenciaMin', frecuencia_min, 'metros', round(metros), 'pasos', pasos),
             'geometry', ST_AsGeoJSON(geom, 5)::json)
           order by substr(codigo, 2)::int, sentido)) geojson
         from trazados`,
      ),
    );
    return fila!.geojson;
  }

  @Get('salud')
  @Documentar('Comprueba que la API y la base responden')
  async salud() {
    await this.base.como({ rol: 'anonimo' }, (q) => q.consultar('select 1'));
    return { estado: 'ok' };
  }
}
