export class ErrorDeApi extends Error {
  constructor(
    mensaje: string,
    readonly estado: number,
  ) {
    super(mensaje);
  }
}

const SIN_CONEXION = 'No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.';
const MARCA_SESION = 'con-sesion';

/** Las cookies de sesión no se pueden leer: esta marca evita preguntar por ella sin necesidad. */
export const haySesion = () => localStorage.getItem(MARCA_SESION) === '1';
export const marcarSesion = (abierta: boolean) =>
  abierta ? localStorage.setItem(MARCA_SESION, '1') : localStorage.removeItem(MARCA_SESION);

interface Opciones {
  metodo?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  cuerpo?: unknown;
  /** Clave de un viaje compartido. */
  portador?: string;
}

async function enviar(ruta: string, { metodo = 'GET', cuerpo, portador }: Opciones) {
  try {
    return await fetch(`/api${ruta}`, {
      method: metodo,
      headers: {
        ...(cuerpo !== undefined && { 'Content-Type': 'application/json' }),
        ...(portador && { Authorization: `Bearer ${portador}` }),
      },
      ...(cuerpo !== undefined && { body: JSON.stringify(cuerpo) }),
    });
  } catch {
    throw new ErrorDeApi(SIN_CONEXION, 0);
  }
}

/** Una sola pestaña a la vez: el token de renovación sirve una vez y repetirlo cierra la sesión. */
const renovar = (vencio: number) =>
  navigator.locks.request('renovar-sesion', async () => {
    // Otra pestaña, u otra petición, pudo renovarla mientras esta esperaba.
    if (Number(localStorage.getItem('sesion-renovada')) > vencio) return true;
    const respuesta = await enviar('/cuenta/renovar', { metodo: 'POST' });
    if (respuesta.ok) localStorage.setItem('sesion-renovada', String(Date.now()));
    else if (respuesta.status === 401) marcarSesion(false);
    return respuesta.ok;
  });

export async function pedir<T = void>(ruta: string, opciones: Opciones = {}): Promise<T> {
  const inicio = Date.now();
  let respuesta = await enviar(ruta, opciones);
  if (respuesta.status === 401 && haySesion() && (await renovar(inicio)))
    respuesta = await enviar(ruta, opciones);

  const texto = await respuesta.text();
  const esJson = respuesta.headers.get('content-type')?.includes('json');
  if (respuesta.ok) return (esJson ? JSON.parse(texto) : undefined) as T;
  if (!esJson) throw new ErrorDeApi(SIN_CONEXION, respuesta.status);
  const { message, campos } = JSON.parse(texto) as {
    message: string;
    campos?: { message: string }[];
  };
  throw new ErrorDeApi(campos?.[0]?.message ?? message, respuesta.status);
}

export const mensajeDe = (error: unknown): string =>
  error instanceof ErrorDeApi ? error.message : 'Algo salió mal. Intenta de nuevo.';
