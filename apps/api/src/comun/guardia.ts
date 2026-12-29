import {
  createParamDecorator,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Rol } from '@movilidad/shared';
import type { Request, Response } from 'express';
import type { Contexto } from '../base/base-datos.ts';
import { CONFIG, type Config } from '../config.ts';
import { CONTADOR, type Contador } from './limite.ts';
import { COOKIE_ACCESO, Tokens, type Sesion } from './tokens.ts';

type Peticion = Request & { sesion?: Sesion };

interface Cuota {
  usos: number;
  segundos: number;
}

const PUBLICO = 'publico';
const ROLES = 'roles';
const LIMITE = 'limite';

/** Toda ruta exige sesión salvo que se marque así. */
export const Publico = () => SetMetadata(PUBLICO, true);
/** `admin` siempre pasa. */
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES, roles);
/** Usos por ventana, por usuario o, sin sesión, por IP. */
export const Limite = (usos: number, segundos: number) =>
  SetMetadata(LIMITE, { usos, segundos } satisfies Cuota);

/** Identidad para la base de datos: las políticas de fila dependen de ella. */
export const Quien = createParamDecorator((_, contexto: ExecutionContext): Contexto => {
  const { sesion } = contexto.switchToHttp().getRequest<Peticion>();
  return sesion ?? { rol: 'anonimo' };
});

const CUOTA_GENERAL: Cuota = { usos: 150, segundos: 60 };
const SOLO_LECTURA = ['GET', 'HEAD', 'OPTIONS'];

@Injectable()
export class Guardia implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(Tokens) private readonly tokens: Tokens,
    @Inject(CONTADOR) private readonly contador: Contador,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const peticion = contexto.switchToHttp().getRequest<Peticion>();
    const respuesta = contexto.switchToHttp().getResponse<Response>();
    const marca = <T>(clave: string) =>
      this.reflector.getAllAndOverride<T | undefined>(clave, [
        contexto.getHandler(),
        contexto.getClass(),
      ]);

    await this.limitar('general', CUOTA_GENERAL, `ip:${peticion.ip}`, respuesta);

    // Refuerza SameSite: otro sitio no puede escribir en nombre del usuario.
    const { origin } = peticion.headers;
    if (!SOLO_LECTURA.includes(peticion.method) && origin && !this.config.origenes.includes(origin))
      throw new ForbiddenException('Origen no permitido');

    const sesion = await this.tokens.leerAcceso(peticion.cookies[COOKIE_ACCESO]);
    if (sesion) peticion.sesion = sesion;

    if (!marca(PUBLICO)) {
      if (!sesion) throw new UnauthorizedException('Inicia sesión para continuar');
      const roles = marca<Rol[]>(ROLES);
      if (roles && sesion.rol !== 'admin' && !roles.includes(sesion.rol))
        throw new ForbiddenException('Tu cuenta no tiene permiso para esto');
    }

    const cuota = marca<Cuota>(LIMITE);
    if (cuota) {
      const ruta = `${contexto.getClass().name}.${contexto.getHandler().name}`;
      const quien = sesion ? `usuario:${sesion.usuario}` : `ip:${peticion.ip}`;
      await this.limitar(ruta, cuota, quien, respuesta);
    }
    return true;
  }

  private async limitar(ruta: string, cuota: Cuota, quien: string, respuesta: Response) {
    if ((await this.contador.sumar(`${ruta}:${quien}`, cuota.segundos)) <= cuota.usos) return;
    respuesta.setHeader('Retry-After', cuota.segundos);
    throw new HttpException('Demasiadas peticiones. Espera un momento.', 429);
  }
}
