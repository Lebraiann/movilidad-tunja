import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { BaseDatos } from './base/base-datos.ts';
import { cargarDatos } from './base/cargar.ts';
import { CarpoolController } from './carpool/carpool.controller.ts';
import { Carpool } from './carpool/carpool.ts';
import { CompartirController } from './compartir/compartir.controller.ts';
import { Guardia } from './comun/guardia.ts';
import { CONTADOR, ContadorEnMemoria, ContadorRedis } from './comun/limite.ts';
import { soloDesdeLaWeb } from './comun/origen-web.ts';
import { TiempoReal } from './comun/tiempo-real.ts';
import { Tokens } from './comun/tokens.ts';
import { CONFIG, type Config } from './config.ts';
import { Antibot } from './cuenta/antibot.ts';
import { Correos } from './cuenta/correos.ts';
import { CuentaController } from './cuenta/cuenta.controller.ts';
import { Cuentas } from './cuenta/cuentas.ts';
import { ReportesController } from './reportes/reportes.controller.ts';
import { Reportes } from './reportes/reportes.ts';
import { RutasController } from './rutas.controller.ts';
import { Calles } from './viajes/calles.ts';
import { Planificador } from './viajes/planificador.ts';
import { ViajesController } from './viajes/viajes.controller.ts';

@Module({})
class Aplicacion {}

export async function crearAplicacion(config: Config): Promise<NestExpressApplication> {
  const base = await BaseDatos.abrir(config);
  await cargarDatos(base);

  const app = await NestFactory.create<NestExpressApplication>(
    {
      module: Aplicacion,
      controllers: [
        RutasController,
        ViajesController,
        CuentaController,
        ReportesController,
        CarpoolController,
        CompartirController,
      ],
      providers: [
        { provide: CONFIG, useValue: config },
        // Con fábrica, Nest cierra la conexión al apagar.
        { provide: BaseDatos, useFactory: () => base },
        { provide: Calles, useFactory: () => Calles.cargar() },
        {
          provide: CONTADOR,
          useFactory: () =>
            config.redisUrl ? new ContadorRedis(config.redisUrl) : new ContadorEnMemoria(),
        },
        { provide: APP_GUARD, useClass: Guardia },
        Antibot,
        Carpool,
        Correos,
        Cuentas,
        Planificador,
        Reportes,
        TiempoReal,
        Tokens,
      ],
    },
    { logger: ['error', 'warn'], bodyParser: false },
  );

  app.setGlobalPrefix('api');
  app.set('trust proxy', config.claveProxy ? 1 : config.proxies);
  app.disable('x-powered-by');
  app.use(helmet());
  if (config.claveProxy) app.use(soloDesdeLaWeb(config.claveProxy));
  app.use(cookieParser());
  app.useBodyParser('json', { limit: '10kb' });

  const documento = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Movilidad Tunja')
      .setDescription(
        'Rutas de bus, viajes, reportes y viajes compartidos. Los recorridos son estimaciones a partir del Decreto 0086 de 2026.',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .build(),
  );
  SwaggerModule.setup('api/docs', app, documento);

  app.enableShutdownHooks();
  await app.init();
  app.get(TiempoReal).conectar(app.getHttpServer());
  return app;
}
