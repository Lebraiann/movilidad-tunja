import {
  Body,
  Controller,
  Delete,
  Get,
  GoneException,
  Headers,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  abrirCompartidoSchema,
  compartirSchema,
  ubicacionCifradaSchema,
  type Compartido,
  type UbicacionCompartida,
} from '@movilidad/shared';
import type { z } from 'zod';
import { BaseDatos, SISTEMA } from '../base/base-datos.ts';
import { Documentar } from '../comun/documentar.ts';
import { Limite, Publico } from '../comun/guardia.ts';
import { Tokens } from '../comun/tokens.ts';
import { segun } from '../comun/zod.ts';

const TERMINADO = 'Este viaje ya terminó o el enlace ya se usó';

const portador = (encabezado: string | undefined) => encabezado?.replace(/^Bearer /, '') ?? '';

/**
 * Relevo de ubicaciones cifradas de extremo a extremo. La llave viaja en la parte del enlace
 * que los navegadores no envían al servidor. Solo se guarda la última posición.
 */
@ApiTags('Compartir viaje')
@Controller('compartir')
@Publico()
export class CompartirController {
  constructor(
    @Inject(BaseDatos) private readonly base: BaseDatos,
    @Inject(Tokens) private readonly tokens: Tokens,
  ) {}

  @Post()
  @Limite(10, 3600)
  @Documentar('Crea un enlace temporal', compartirSchema)
  async crear(
    @Body(segun(compartirSchema)) { minutos }: z.output<typeof compartirSchema>,
  ): Promise<Compartido> {
    const claveDueno = this.tokens.aleatorio();
    const invitacion = this.tokens.aleatorio();
    const [fila] = await this.base.como(SISTEMA, (q) =>
      q.consultar<{ id: string; expira_en: Date }>(
        `insert into compartidos (dueno_hash, invitacion_hash, expira_en)
         values ($1, $2, now() + make_interval(mins => $3)) returning id, expira_en`,
        [this.tokens.huella(claveDueno), this.tokens.huella(invitacion), minutos],
      ),
    );
    return { id: fila!.id, claveDueno, invitacion, expiraEn: fila!.expira_en.toISOString() };
  }

  @Post(':id/abrir')
  @HttpCode(200)
  @Limite(30, 600)
  @Documentar('Canjea la invitación. Sirve una sola vez', abrirCompartidoSchema)
  async abrir(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(segun(abrirCompartidoSchema)) { invitacion }: z.output<typeof abrirCompartidoSchema>,
  ): Promise<{ claveVisor: string }> {
    const claveVisor = this.tokens.aleatorio();
    const abiertos = await this.base.como(SISTEMA, (q) =>
      q.consultar(
        `update compartidos set invitacion_hash = null, visor_hash = $3
         where id = $1 and invitacion_hash = $2 and expira_en > now() returning id`,
        [id, this.tokens.huella(invitacion), this.tokens.huella(claveVisor)],
      ),
    );
    if (abiertos.length === 0) throw new GoneException(TERMINADO);
    return { claveVisor };
  }

  @Put(':id')
  @HttpCode(204)
  @ApiBearerAuth()
  @Documentar('Actualiza la ubicación cifrada', ubicacionCifradaSchema)
  async actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') autorizacion: string | undefined,
    @Body(segun(ubicacionCifradaSchema)) { cifrado }: z.output<typeof ubicacionCifradaSchema>,
  ): Promise<void> {
    const vigentes = await this.base.como(SISTEMA, (q) =>
      q.consultar(
        `update compartidos set cifrado = $3, actualizado_en = now()
         where id = $1 and dueno_hash = $2 and expira_en > now() returning id`,
        [id, this.tokens.huella(portador(autorizacion)), cifrado],
      ),
    );
    if (vigentes.length === 0) throw new GoneException(TERMINADO);
  }

  @Get(':id')
  @ApiBearerAuth()
  @Documentar('Última ubicación cifrada')
  async consultar(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') autorizacion: string | undefined,
  ): Promise<UbicacionCompartida> {
    const [fila] = await this.base.como(SISTEMA, (q) =>
      q.consultar<{ cifrado: string | null; actualizado_en: Date | null; expira_en: Date }>(
        `select cifrado, actualizado_en, expira_en from compartidos
         where id = $1 and visor_hash = $2 and expira_en > now()`,
        [id, this.tokens.huella(portador(autorizacion))],
      ),
    );
    if (!fila) throw new GoneException(TERMINADO);
    return {
      cifrado: fila.cifrado,
      actualizadoEn: fila.actualizado_en?.toISOString() ?? null,
      expiraEn: fila.expira_en.toISOString(),
    };
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiBearerAuth()
  @Documentar('Termina el viaje y borra la ubicación')
  async terminar(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') autorizacion: string | undefined,
  ): Promise<void> {
    await this.base.como(SISTEMA, (q) =>
      q.consultar('delete from compartidos where id = $1 and dueno_hash = $2', [
        id,
        this.tokens.huella(portador(autorizacion)),
      ]),
    );
  }
}
