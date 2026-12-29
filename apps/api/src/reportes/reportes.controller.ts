import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { reporteNuevoSchema, votoSchema, type Reporte } from '@movilidad/shared';
import type { z } from 'zod';
import type { Contexto } from '../base/base-datos.ts';
import { Documentar } from '../comun/documentar.ts';
import { Limite, Publico, Quien } from '../comun/guardia.ts';
import { segun } from '../comun/zod.ts';
import { Reportes } from './reportes.ts';

@ApiTags('Reportes')
@Controller('reportes')
export class ReportesController {
  constructor(@Inject(Reportes) private readonly reportes: Reportes) {}

  @Get()
  @Publico()
  @Documentar('Reportes vigentes, con ubicación aproximada')
  listar(@Quien() quien: Contexto): Promise<Reporte[]> {
    return this.reportes.listar(quien);
  }

  @Post()
  @Limite(6, 600)
  @Documentar('Avisa algo que está pasando. Vence en 20 minutos', reporteNuevoSchema)
  crear(
    @Quien() quien: Contexto,
    @Body(segun(reporteNuevoSchema)) cuerpo: z.output<typeof reporteNuevoSchema>,
  ): Promise<Reporte> {
    return this.reportes.crear(quien, cuerpo);
  }

  @Post(':id/voto')
  @HttpCode(204)
  @Limite(40, 600)
  @Documentar('Confirma o rechaza un reporte ajeno', votoSchema)
  votar(
    @Quien() quien: Contexto,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(segun(votoSchema)) { vale }: z.output<typeof votoSchema>,
  ): Promise<void> {
    return this.reportes.votar(quien, id, vale);
  }

  @Delete(':id')
  @HttpCode(204)
  @Documentar('Retira un reporte propio. Moderación puede retirar cualquiera')
  retirar(@Quien() quien: Contexto, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.reportes.retirar(quien, id);
  }
}
