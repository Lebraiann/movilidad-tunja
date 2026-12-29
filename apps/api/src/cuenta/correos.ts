import { Inject, Injectable } from '@nestjs/common';
import { CONFIG, type Config } from '../config.ts';

export interface Mensaje {
  para: string;
  asunto: string;
  texto: string;
}

const MAX_EN_BUZON = 50;

/** Envía por Resend. En la demostración los guarda en memoria para mostrarlos en pantalla. */
@Injectable()
export class Correos {
  private readonly buzon: Mensaje[] = [];

  constructor(@Inject(CONFIG) private readonly config: Config) {}

  async enviar(mensaje: Mensaje): Promise<void> {
    const { correo, demo } = this.config;
    if (!correo) {
      if (!demo) throw new Error('Falta configurar el envío de correos');
      this.buzon.unshift(mensaje);
      this.buzon.length = Math.min(this.buzon.length, MAX_EN_BUZON);
      return;
    }
    const respuesta = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${correo.llave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: correo.remitente,
        to: mensaje.para,
        subject: mensaje.asunto,
        text: mensaje.texto,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!respuesta.ok) throw new Error(`Resend respondió ${respuesta.status}`);
  }

  /** Solo existe en la demostración. */
  ultimoPara(correo: string): Mensaje | undefined {
    return this.buzon.find(({ para }) => para === correo);
  }
}
