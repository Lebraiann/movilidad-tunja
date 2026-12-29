import { useEffect, useEffectEvent } from 'react';
import type { Reporte, Universidad } from '@movilidad/shared';
import type { Socket } from 'socket.io-client';

interface Eventos {
  reporte: (reporte: Reporte) => void;
  'reporte-retirado': (id: string) => void;
  'cupo-nuevo': (universidad: Universidad) => void;
  'cupo-actualizado': () => void;
  connect: () => void;
}

/** Al cambiar de cuenta se reconecta, porque la sesión se lee una sola vez, al conectar. */
export function useTiempoReal(cuenta: string | null, eventos: Partial<Eventos>): void {
  const avisar = useEffectEvent((nombre: keyof Eventos, dato: never) => {
    (eventos[nombre] as ((dato: never) => void) | undefined)?.(dato);
  });

  useEffect(() => {
    let vigente = true;
    let socket: Socket | undefined;
    // Se carga aparte para no retrasar el mapa.
    import('socket.io-client')
      .then(({ io }) => {
        if (!vigente) return;
        socket = io({ path: '/api/tiempo-real', addTrailingSlash: false });
        socket.on('connect', () => avisar('connect', undefined as never));
        socket.onAny((nombre, dato) => avisar(nombre, dato as never));
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
      socket?.close();
    };
  }, [cuenta]);
}
