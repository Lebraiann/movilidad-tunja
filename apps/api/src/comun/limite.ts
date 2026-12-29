import { Redis } from 'ioredis';

/** Cuenta usos por clave en una ventana fija. */
export interface Contador {
  sumar(clave: string, segundos: number): Promise<number>;
  onModuleDestroy(): void;
}
export const CONTADOR = Symbol('contador');

const MAX_CLAVES = 50_000;

/** Para un solo proceso. Con varias instancias hace falta Redis. */
export class ContadorEnMemoria implements Contador {
  private readonly cuentas = new Map<string, { usos: number; vence: number }>();

  async sumar(clave: string, segundos: number): Promise<number> {
    const ahora = Date.now();
    const cuenta = this.cuentas.get(clave);
    if (cuenta && cuenta.vence > ahora) return ++cuenta.usos;
    this.cuentas.delete(clave);
    if (this.cuentas.size >= MAX_CLAVES) this.hacerEspacio(ahora);
    this.cuentas.set(clave, { usos: 1, vence: ahora + segundos * 1000 });
    return 1;
  }

  /** Un ataque desde muchas IP no debe agotar la memoria. */
  private hacerEspacio(ahora: number) {
    for (const [clave, { vence }] of this.cuentas) if (vence <= ahora) this.cuentas.delete(clave);
    for (const clave of this.cuentas.keys()) {
      if (this.cuentas.size < MAX_CLAVES * 0.9) break;
      this.cuentas.delete(clave);
    }
  }

  onModuleDestroy() {
    this.cuentas.clear();
  }
}

export class ContadorRedis implements Contador {
  private readonly redis: Redis;

  constructor(url: string) {
    this.redis = new Redis(url, {
      maxRetriesPerRequest: 1,
      // La red privada de Railway puede resolver solo a IPv6.
      family: 0,
    });
    this.redis.on('error', (error) => console.error('Redis:', error.message));
  }

  async sumar(clave: string, segundos: number): Promise<number> {
    const usos = await this.redis.eval(
      `local n = redis.call('incr', KEYS[1])
       if n == 1 then redis.call('expire', KEYS[1], ARGV[1]) end
       return n`,
      1,
      `limite:${clave}`,
      segundos,
    );
    return Number(usos);
  }

  onModuleDestroy() {
    this.redis.disconnect();
  }
}
