import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  Inject,
  Ip,
  NotFoundException,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  borrarCuentaSchema,
  cambiarRolSchema,
  claveNuevaSchema,
  entrarSchema,
  recuperarSchema,
  registroSchema,
  verificarSchema,
  type Usuario,
} from '@movilidad/shared';
import type { CookieOptions, Request, Response } from 'express';
import type { z } from 'zod';
import type { Contexto } from '../base/base-datos.ts';
import { Documentar } from '../comun/documentar.ts';
import { Limite, Publico, Quien, Roles } from '../comun/guardia.ts';
import { CONTADOR, type Contador } from '../comun/limite.ts';
import { ACCESO_SEGUNDOS, COOKIE_ACCESO, Tokens } from '../comun/tokens.ts';
import { segun } from '../comun/zod.ts';
import { CONFIG, type Config } from '../config.ts';
import { Antibot } from './antibot.ts';
import { Correos } from './correos.ts';
import { Cuentas, RENOVACION_DIAS, type SesionNueva } from './cuentas.ts';

const COOKIE_RENOVACION = '__Secure-renovacion';
// Los navegadores aceptan cookies `Secure` en http://localhost.
const SEGURA: CookieOptions = { httpOnly: true, secure: true, sameSite: 'strict' };
const DE_ACCESO: CookieOptions = { ...SEGURA, path: '/' };
const DE_RENOVACION: CookieOptions = { ...SEGURA, path: '/api/cuenta' };

const INTENTOS_POR_CORREO = { usos: 10, segundos: 15 * 60 };

@ApiTags('Cuenta')
@Controller('cuenta')
export class CuentaController {
  constructor(
    @Inject(Cuentas) private readonly cuentas: Cuentas,
    @Inject(Tokens) private readonly tokens: Tokens,
    @Inject(Antibot) private readonly antibot: Antibot,
    @Inject(Correos) private readonly correos: Correos,
    @Inject(CONTADOR) private readonly contador: Contador,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  @Post('registro')
  @HttpCode(202)
  @Publico()
  @Limite(10, 3600)
  @Documentar('Crea la cuenta y envía un código al correo', registroSchema)
  async registro(
    @Body(segun(registroSchema)) { antibot, ...datos }: z.output<typeof registroSchema>,
    @Ip() ip: string,
  ) {
    await this.antibot.comprobar(antibot, ip);
    await this.porCorreo(datos.correo);
    await this.cuentas.registrar(datos);
  }

  @Post('verificar')
  @HttpCode(204)
  @Publico()
  @Limite(20, 900)
  @Documentar('Confirma el correo con el código y abre la sesión', verificarSchema)
  async verificar(
    @Body(segun(verificarSchema)) { correo, codigo }: z.output<typeof verificarSchema>,
    @Res({ passthrough: true }) respuesta: Response,
  ) {
    await this.poner(respuesta, await this.cuentas.verificar(correo, codigo));
  }

  @Post('entrar')
  @HttpCode(204)
  @Publico()
  @Limite(20, 900)
  @Documentar('Abre la sesión', entrarSchema)
  async entrar(
    @Body(segun(entrarSchema)) { correo, clave }: z.output<typeof entrarSchema>,
    @Res({ passthrough: true }) respuesta: Response,
  ) {
    await this.porCorreo(correo);
    await this.poner(respuesta, await this.cuentas.entrar(correo, clave));
  }

  @Post('renovar')
  @HttpCode(204)
  @Publico()
  @Documentar('Cambia el token de renovación por uno nuevo')
  async renovar(@Req() peticion: Request, @Res({ passthrough: true }) respuesta: Response) {
    const token: unknown = peticion.cookies[COOKIE_RENOVACION];
    if (typeof token !== 'string') throw new UnauthorizedException('No hay sesión');
    try {
      await this.poner(respuesta, await this.cuentas.renovar(token));
    } catch (error) {
      if (error instanceof UnauthorizedException) this.quitar(respuesta);
      throw error;
    }
  }

  @Post('salir')
  @HttpCode(204)
  @Publico()
  @Documentar('Cierra la sesión')
  async salir(@Req() peticion: Request, @Res({ passthrough: true }) respuesta: Response) {
    const token: unknown = peticion.cookies[COOKIE_RENOVACION];
    if (typeof token === 'string') await this.cuentas.salir(token);
    this.quitar(respuesta);
  }

  @Post('recuperar')
  @HttpCode(202)
  @Publico()
  @Limite(10, 3600)
  @Documentar('Envía un código para cambiar la contraseña', recuperarSchema)
  async recuperar(@Body(segun(recuperarSchema)) { correo }: z.output<typeof recuperarSchema>) {
    await this.porCorreo(correo);
    // Sin esperar: la demora del envío revelaría si el correo existe.
    this.cuentas
      .pedirRecuperacion(correo)
      .catch((error: Error) => console.error('Recuperación:', error.message));
  }

  @Post('clave')
  @HttpCode(204)
  @Publico()
  @Limite(20, 900)
  @Documentar('Cambia la contraseña con el código recibido', claveNuevaSchema)
  async clave(@Body(segun(claveNuevaSchema)) cuerpo: z.output<typeof claveNuevaSchema>) {
    await this.cuentas.cambiarClave(cuerpo.correo, cuerpo.codigo, cuerpo.clave);
  }

  @Get()
  @Documentar('Datos de la cuenta propia')
  consultar(@Quien() quien: Contexto): Promise<Usuario> {
    return this.cuentas.consultar(quien);
  }

  @Delete()
  @HttpCode(204)
  @Limite(5, 900)
  @Documentar('Borra la cuenta y sus datos', borrarCuentaSchema)
  async borrar(
    @Quien() quien: Contexto,
    @Body(segun(borrarCuentaSchema)) { clave }: z.output<typeof borrarCuentaSchema>,
    @Res({ passthrough: true }) respuesta: Response,
  ) {
    await this.cuentas.borrar(quien, clave);
    this.quitar(respuesta);
  }

  @Patch('rol')
  @HttpCode(204)
  @Roles('admin')
  @Documentar('Cambia el rol de otra cuenta', cambiarRolSchema)
  async cambiarRol(
    @Quien() quien: Contexto,
    @Body(segun(cambiarRolSchema)) { correo, rol }: z.output<typeof cambiarRolSchema>,
  ) {
    await this.cuentas.cambiarRol(quien, correo, rol);
  }

  @Post('buzon-demo')
  @HttpCode(200)
  @Publico()
  @Documentar('Último correo enviado. Solo existe en la demostración local', recuperarSchema)
  buzon(@Body(segun(recuperarSchema)) { correo }: z.output<typeof recuperarSchema>) {
    const mensaje = this.config.demo && this.correos.ultimoPara(correo);
    if (!mensaje) throw new NotFoundException();
    return { asunto: mensaje.asunto, texto: mensaje.texto };
  }

  /** Además del límite por IP, para frenar ataques repartidos contra una cuenta. */
  private async porCorreo(correo: string) {
    const { usos, segundos } = INTENTOS_POR_CORREO;
    if ((await this.contador.sumar(`correo:${this.tokens.huella(correo)}`, segundos)) > usos)
      throw new HttpException('Demasiados intentos. Espera 15 minutos.', 429);
  }

  private async poner(respuesta: Response, sesion: SesionNueva) {
    respuesta.cookie(COOKIE_ACCESO, await this.tokens.firmarAcceso(sesion), {
      ...DE_ACCESO,
      maxAge: ACCESO_SEGUNDOS * 1000,
    });
    respuesta.cookie(COOKIE_RENOVACION, sesion.renovacion, {
      ...DE_RENOVACION,
      maxAge: RENOVACION_DIAS * 24 * 3600 * 1000,
    });
  }

  private quitar(respuesta: Response) {
    respuesta.clearCookie(COOKIE_ACCESO, DE_ACCESO);
    respuesta.clearCookie(COOKIE_RENOVACION, DE_RENOVACION);
  }
}
