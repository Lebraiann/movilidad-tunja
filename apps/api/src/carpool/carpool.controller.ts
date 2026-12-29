import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { cupoNuevoSchema, responderSolicitudSchema, type Cupo } from '@movilidad/shared';
import type { z } from 'zod';
import type { Contexto } from '../base/base-datos.ts';
import { Documentar } from '../comun/documentar.ts';
import { Limite, Quien, Roles } from '../comun/guardia.ts';
import { segun } from '../comun/zod.ts';
import { Carpool } from './carpool.ts';

@ApiTags('Viajes compartidos universitarios')
@Controller('carpool')
@Roles('conductor_verificado')
export class CarpoolController {
  constructor(@Inject(Carpool) private readonly carpool: Carpool) {}

  @Get()
  @Documentar('Viajes próximos, con las solicitudes propias y las recibidas')
  listar(@Quien() quien: Contexto): Promise<Cupo[]> {
    return this.carpool.listar(quien);
  }

  @Post()
  @HttpCode(204)
  @Limite(10, 3600)
  @Documentar('Publica cupos hacia una universidad o desde ella', cupoNuevoSchema)
  publicar(
    @Quien() quien: Contexto,
    @Body(segun(cupoNuevoSchema)) cuerpo: z.output<typeof cupoNuevoSchema>,
  ): Promise<void> {
    return this.carpool.publicar(quien, cuerpo);
  }

  @Post(':id/solicitudes')
  @HttpCode(204)
  @Limite(20, 3600)
  @Documentar('Pide un cupo')
  pedir(@Quien() quien: Contexto, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.carpool.pedir(quien, id);
  }

  @Patch('solicitudes/:id')
  @HttpCode(204)
  @Documentar(
    'Acepta o rechaza una solicitud. Al aceptar se comparten los correos',
    responderSolicitudSchema,
  )
  responder(
    @Quien() quien: Contexto,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(segun(responderSolicitudSchema)) { aceptar }: z.output<typeof responderSolicitudSchema>,
  ): Promise<void> {
    return this.carpool.responder(quien, id, aceptar);
  }

  @Delete(':id')
  @HttpCode(204)
  @Documentar('Cancela un viaje propio')
  cancelar(@Quien() quien: Contexto, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.carpool.cancelar(quien, id);
  }
}
