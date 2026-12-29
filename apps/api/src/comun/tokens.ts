import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ROLES, type Rol } from '@movilidad/shared';
import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';
import { CONFIG, type Config } from '../config.ts';

export const COOKIE_ACCESO = '__Host-acceso';
export const ACCESO_SEGUNDOS = 15 * 60;

const EMISOR = 'movilidad-tunja';

const contenidoSchema = z.object({ sub: z.uuid(), rol: z.enum(ROLES) });

export interface Sesion {
  usuario: string;
  rol: Rol;
}

@Injectable()
export class Tokens {
  private readonly llave: Uint8Array;

  constructor(@Inject(CONFIG) private readonly config: Config) {
    this.llave = new TextEncoder().encode(config.secreto);
  }

  firmarAcceso({ usuario, rol }: Sesion): Promise<string> {
    return new SignJWT({ rol })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(usuario)
      .setIssuer(EMISOR)
      .setAudience(EMISOR)
      .setIssuedAt()
      .setExpirationTime(`${ACCESO_SEGUNDOS}s`)
      .sign(this.llave);
  }

  async leerAcceso(token: unknown): Promise<Sesion | undefined> {
    if (typeof token !== 'string') return undefined;
    try {
      const { payload } = await jwtVerify(token, this.llave, {
        algorithms: ['HS256'],
        issuer: EMISOR,
        audience: EMISOR,
      });
      const { sub, rol } = contenidoSchema.parse(payload);
      return { usuario: sub, rol };
    } catch {
      return undefined;
    }
  }

  /** Secreto de un solo uso, de 256 bits. En la base solo se guarda su huella. */
  aleatorio(): string {
    return randomBytes(32).toString('base64url');
  }

  /** Con llave: quien lea la base no puede probar códigos de 6 dígitos hasta acertar. */
  huella(secreto: string): string {
    return createHmac('sha256', this.config.secreto).update(secreto).digest('base64url');
  }

  coincide(secreto: string, huella: string): boolean {
    const a = Buffer.from(this.huella(secreto));
    const b = Buffer.from(huella);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
