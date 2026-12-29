import { randomInt, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Rol, Usuario } from '@movilidad/shared';
import { BaseDatos, SISTEMA, type Consultor, type Contexto } from '../base/base-datos.ts';
import { Tokens, type Sesion } from '../comun/tokens.ts';
import { CONFIG, type Config } from '../config.ts';
import { claveCorrecta, protegerClave } from './claves.ts';
import { Correos } from './correos.ts';

const MAX_INTENTOS = 5;
export const RENOVACION_DIAS = 30;

type Proposito = 'verificar' | 'recuperar';

export interface SesionNueva extends Sesion {
  renovacion: string;
}

const CODIGO_INVALIDO = 'El código no es válido o ya venció';

@Injectable()
export class Cuentas {
  constructor(
    @Inject(BaseDatos) private readonly base: BaseDatos,
    @Inject(Tokens) private readonly tokens: Tokens,
    @Inject(Correos) private readonly correos: Correos,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  /** Responde igual exista o no la cuenta: lo que cambia es el correo que llega. */
  async registrar(datos: { nombre: string; correo: string; clave: string }): Promise<void> {
    const claveHash = await protegerClave(datos.clave);
    const codigo = await this.base.como(SISTEMA, async (q) => {
      // Una cuenta sin verificar no es de nadie todavía: se puede volver a registrar.
      const [usuario] = await q.consultar<{ id: string }>(
        `insert into usuarios (correo, nombre, clave_hash) values ($1, $2, $3)
         on conflict (correo) do update set nombre = $2, clave_hash = $3
           where not usuarios.verificado
         returning id`,
        [datos.correo, datos.nombre, claveHash],
      );
      return usuario && this.crearCodigo(q, usuario.id, 'verificar');
    });
    await this.correos.enviar(
      codigo
        ? {
            para: datos.correo,
            asunto: `${codigo} es tu código de Movilidad Tunja`,
            texto: `Tu código es ${codigo}. Vence en 15 minutos. Si no lo pediste, ignora este correo.`,
          }
        : {
            para: datos.correo,
            asunto: 'Ya tienes una cuenta en Movilidad Tunja',
            texto: 'Alguien intentó registrarse con tu correo. Si fuiste tú, inicia sesión.',
          },
    );
  }

  async verificar(correo: string, codigo: string): Promise<SesionNueva> {
    const usuario = await this.gastarCodigo(correo, codigo, 'verificar');
    return this.base.como(SISTEMA, async (q) => {
      // Un correo institucional verificado abre los viajes compartidos universitarios.
      const rol: Rol =
        correo === this.config.adminCorreo
          ? 'admin'
          : /@([a-z0-9-]+\.)+edu\.co$/.test(correo)
            ? 'conductor_verificado'
            : 'pasajero';
      await q.consultar('update usuarios set verificado = true, rol = $2 where id = $1', [
        usuario,
        rol,
      ]);
      return this.abrirSesion(q, { usuario, rol });
    });
  }

  async entrar(correo: string, clave: string): Promise<SesionNueva> {
    const [cuenta] = await this.base.como(SISTEMA, (q) =>
      q.consultar<{ id: string; rol: Rol; clave_hash: string }>(
        'select id, rol, clave_hash from usuarios where correo = $1 and verificado',
        [correo],
      ),
    );
    if (!(await claveCorrecta(clave, cuenta?.clave_hash)) || !cuenta)
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    return this.base.como(SISTEMA, (q) =>
      this.abrirSesion(q, { usuario: cuenta.id, rol: cuenta.rol }),
    );
  }

  /** Cada token de renovación sirve una vez. Si se repite, alguien lo copió: se cierra todo. */
  async renovar(token: string): Promise<SesionNueva> {
    const nueva = await this.base.como(SISTEMA, async (q) => {
      const huella = this.tokens.huella(token);
      const [sesion] = await q.consultar<{ familia: string; usuario: string; rol: Rol }>(
        `update sesiones s set usada = true from usuarios u
         where token_hash = $1 and not usada and expira_en > now() and u.id = s.usuario
         returning s.familia, s.usuario, u.rol`,
        [huella],
      );
      if (sesion) return this.abrirSesion(q, sesion, sesion.familia);
      await q.consultar(
        'delete from sesiones where familia in (select familia from sesiones where token_hash = $1)',
        [huella],
      );
      return undefined;
    });
    if (!nueva) throw new UnauthorizedException('Tu sesión terminó. Vuelve a entrar.');
    return nueva;
  }

  async salir(token: string): Promise<void> {
    await this.base.como(SISTEMA, (q) =>
      q.consultar(
        'delete from sesiones where familia in (select familia from sesiones where token_hash = $1)',
        [this.tokens.huella(token)],
      ),
    );
  }

  async pedirRecuperacion(correo: string): Promise<void> {
    const codigo = await this.base.como(SISTEMA, async (q) => {
      const [cuenta] = await q.consultar<{ id: string }>(
        'select id from usuarios where correo = $1 and verificado',
        [correo],
      );
      return cuenta && this.crearCodigo(q, cuenta.id, 'recuperar');
    });
    if (!codigo) return;
    await this.correos.enviar({
      para: correo,
      asunto: `${codigo} es tu código para cambiar la contraseña`,
      texto: `Tu código es ${codigo}. Vence en 15 minutos. Si no lo pediste, ignora este correo.`,
    });
  }

  /** Cierra las sesiones abiertas: quien cambia la clave puede estar echando a un intruso. */
  async cambiarClave(correo: string, codigo: string, clave: string): Promise<void> {
    const claveHash = await protegerClave(clave);
    const usuario = await this.gastarCodigo(correo, codigo, 'recuperar');
    await this.base.como(SISTEMA, async (q) => {
      await q.consultar('update usuarios set clave_hash = $2 where id = $1', [usuario, claveHash]);
      await q.consultar('delete from sesiones where usuario = $1', [usuario]);
    });
  }

  async consultar(quien: Contexto): Promise<Usuario> {
    const [usuario] = await this.base.como(quien, (q) =>
      q.consultar<Usuario>(
        'select id, nombre, correo, rol, reputacion from usuarios where id = $1',
        [quien.usuario],
      ),
    );
    if (!usuario) throw new UnauthorizedException('Esta cuenta ya no existe');
    return usuario;
  }

  /** Borra la cuenta y, en cascada, todo lo que tenga su nombre. */
  async borrar({ usuario }: Contexto, clave: string): Promise<void> {
    const [cuenta] = await this.base.como(SISTEMA, (q) =>
      q.consultar<{ clave_hash: string }>('select clave_hash from usuarios where id = $1', [
        usuario,
      ]),
    );
    if (!(await claveCorrecta(clave, cuenta?.clave_hash)))
      throw new ForbiddenException('La contraseña no coincide');
    await this.base.como(SISTEMA, (q) =>
      q.consultar('delete from usuarios where id = $1', [usuario]),
    );
  }

  async cambiarRol(quien: Contexto, correo: string, rol: Rol): Promise<void> {
    const cambiados = await this.base.como(quien, async (q) => {
      const [cuenta] = await q.consultar<{ id: string }>(
        'update usuarios set rol = $2 where correo = $1 and verificado returning id',
        [correo, rol],
      );
      if (cuenta?.id === quien.usuario) throw new ConflictException('No puedes cambiar tu rol');
      return cuenta;
    });
    if (!cambiados) throw new NotFoundException('No hay una cuenta con ese correo');
  }

  private async abrirSesion(
    q: Consultor,
    { usuario, rol }: Sesion,
    familia: string = randomUUID(),
  ): Promise<SesionNueva> {
    const renovacion = this.tokens.aleatorio();
    await q.consultar('delete from sesiones where usuario = $1 and expira_en < now()', [usuario]);
    await q.consultar(
      `insert into sesiones (token_hash, familia, usuario, expira_en)
       values ($1, $2, $3, now() + make_interval(days => $4))`,
      [this.tokens.huella(renovacion), familia, usuario, RENOVACION_DIAS],
    );
    return { usuario, rol, renovacion };
  }

  private async crearCodigo(q: Consultor, usuario: string, proposito: Proposito): Promise<string> {
    const codigo = randomInt(1_000_000).toString().padStart(6, '0');
    await q.consultar(
      `insert into codigos (usuario, proposito, codigo_hash, expira_en)
       values ($1, $2, $3, now() + interval '15 minutes')
       on conflict (usuario, proposito) do update
         set codigo_hash = excluded.codigo_hash, expira_en = excluded.expira_en, intentos = 0`,
      [usuario, proposito, this.tokens.huella(`${usuario}:${codigo}`)],
    );
    return codigo;
  }

  private async gastarCodigo(correo: string, codigo: string, proposito: Proposito) {
    const usuario = await this.base.como(SISTEMA, async (q) => {
      // El intento se cuenta antes de comparar, para que probar en paralelo no dé ventaja.
      const [fila] = await q.consultar<{ usuario: string; codigo_hash: string }>(
        `update codigos c set intentos = intentos + 1 from usuarios u
         where u.id = c.usuario and u.correo = $1 and proposito = $2
           and c.expira_en > now() and intentos < ${MAX_INTENTOS}
         returning c.usuario, codigo_hash`,
        [correo, proposito],
      );
      if (!fila || !this.tokens.coincide(`${fila.usuario}:${codigo}`, fila.codigo_hash))
        return undefined;
      await q.consultar('delete from codigos where usuario = $1 and proposito = $2', [
        fila.usuario,
        proposito,
      ]);
      return fila.usuario;
    });
    if (!usuario) throw new BadRequestException(CODIGO_INVALIDO);
    return usuario;
  }
}
