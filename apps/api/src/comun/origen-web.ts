import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import type { NextFunction, Request, Response } from 'express';

const huella = (texto: string) => createHash('sha256').update(texto).digest();

export function vieneDeLaWeb(encabezados: IncomingHttpHeaders, clave: string): boolean {
  const recibida = encabezados['x-clave-proxy'];
  return typeof recibida === 'string' && timingSafeEqual(huella(recibida), huella(clave));
}

/**
 * La API tiene dirección pública, pero solo atiende a la web. Así nadie se salta el borde que fija
 * la IP real, de la que dependen los límites de uso.
 */
export function soloDesdeLaWeb(clave: string) {
  return (peticion: Request, respuesta: Response, seguir: NextFunction) => {
    // La plataforma consulta el estado sin conocer la clave.
    if (peticion.path === '/api/salud') return seguir();
    if (!vieneDeLaWeb(peticion.headers, clave))
      return respuesta.status(403).json({ statusCode: 403, message: 'Acceso no permitido' });
    const ip = peticion.headers['x-ip-cliente'];
    peticion.headers['x-forwarded-for'] = typeof ip === 'string' ? ip : '';
    seguir();
  };
}
