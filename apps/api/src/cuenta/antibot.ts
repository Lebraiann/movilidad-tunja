import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { CONFIG, type Config } from '../config.ts';

const respuestaSchema = z.object({ success: z.boolean() });

/** Cloudflare Turnstile. Sin llave configurada (demostración) no se exige. */
@Injectable()
export class Antibot {
  constructor(@Inject(CONFIG) private readonly config: Config) {}

  async comprobar(token: string | undefined, ip: string | undefined): Promise<void> {
    const { turnstileSecreto } = this.config;
    if (!turnstileSecreto) return;
    const respuesta = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({
        secret: turnstileSecreto,
        response: token ?? '',
        ...(ip && { remoteip: ip }),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!respuestaSchema.parse(await respuesta.json()).success)
      throw new ForbiddenException('No pudimos comprobar que eres una persona');
  }
}
