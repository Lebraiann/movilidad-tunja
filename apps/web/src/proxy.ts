import { NextResponse, type NextRequest } from 'next/server';

const CLAVE = process.env['CLAVE_PROXY'];

/**
 * Identifica a la web ante la API y le indica la IP del cliente. Vercel sobrescribe
 * X-Forwarded-For, así que el valor no lo controla quien hace la petición.
 */
export function proxy(peticion: NextRequest) {
  if (!CLAVE) return NextResponse.next();
  const encabezados = new Headers(peticion.headers);
  encabezados.set('x-clave-proxy', CLAVE);
  encabezados.set('x-ip-cliente', peticion.headers.get('x-forwarded-for')?.split(',')[0] ?? '');
  return NextResponse.next({ request: { headers: encabezados } });
}

export const config = { matcher: '/api/:path*' };
