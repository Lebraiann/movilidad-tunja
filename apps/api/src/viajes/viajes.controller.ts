import {
  Body,
  Controller,
  HttpCode,
  Inject,
  Post,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  cotizarSchema,
  cotizarTaxi,
  planearSchema,
  type CotizacionTaxi,
  type Plan,
  type Punto,
} from '@movilidad/shared';
import type { z } from 'zod';
import { Documentar } from '../comun/documentar.ts';
import { Limite, Publico } from '../comun/guardia.ts';
import { segun } from '../comun/zod.ts';
import { Calles, metrosEntre } from './calles.ts';
import { Planificador } from './planificador.ts';

const TERMINAL: Punto = { lat: 5.53088, lon: -73.34496 };
const RADIO_TERMINAL_M = 250;

const instante = (salida: string | undefined) => (salida ? new Date(salida) : new Date());

// Origen y destino van en el cuerpo, no en la dirección, para que no queden en registros.
@ApiTags('Viajes')
@Controller('viajes')
@Publico()
export class ViajesController {
  constructor(
    @Inject(Planificador) private readonly planificador: Planificador,
    @Inject(Calles) private readonly calles: Calles,
  ) {}

  @Post('planear')
  @HttpCode(200)
  @Limite(30, 60)
  @Documentar('Combina caminata y bus entre dos puntos', planearSchema)
  planear(@Body(segun(planearSchema)) cuerpo: z.output<typeof planearSchema>): Promise<Plan> {
    return this.planificador.planear(cuerpo.origen, cuerpo.destino, instante(cuerpo.salida));
  }

  @Post('taxi')
  @HttpCode(200)
  @Limite(30, 60)
  @Documentar('Estima el valor de una carrera de taxi', cotizarSchema)
  taxi(@Body(segun(cotizarSchema)) cuerpo: z.output<typeof cotizarSchema>): CotizacionTaxi {
    const { origen, destino, porSolicitud } = cuerpo;
    const camino = this.calles.camino(origen, destino, false);
    if (!camino) throw new UnprocessableEntityException('No hay camino en carro entre esos puntos');
    return {
      metros: Math.round(camino.metros),
      linea: camino.linea,
      ...cotizarTaxi({
        metros: camino.metros,
        instante: instante(cuerpo.salida),
        porSolicitud,
        alTerminal: metrosEntre(destino, TERMINAL) <= RADIO_TERMINAL_M,
      }),
    };
  }
}
