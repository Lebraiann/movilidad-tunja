import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const calcular = promisify(argon2);

/** Mínimos recomendados por OWASP para Argon2id. */
const COSTO = { memory: 19 * 1024, passes: 2, parallelism: 1, tagLength: 32 };

const derivar = (clave: string, sal: Buffer) =>
  calcular('argon2id', { ...COSTO, message: Buffer.from(clave.normalize('NFKC')), nonce: sal });

export async function protegerClave(clave: string): Promise<string> {
  const sal = randomBytes(16);
  return `${sal.toString('base64url')}.${(await derivar(clave, sal)).toString('base64url')}`;
}

const SENUELO = protegerClave(randomBytes(16).toString('hex'));

/** Sin cuenta también calcula, para que el tiempo de respuesta no revele qué correos existen. */
export async function claveCorrecta(clave: string, guardada: string | undefined): Promise<boolean> {
  const [sal, huella] = (guardada ?? (await SENUELO))
    .split('.')
    .map((p) => Buffer.from(p, 'base64url'));
  const igual = timingSafeEqual(await derivar(clave, sal!), huella!);
  return igual && guardada !== undefined;
}
