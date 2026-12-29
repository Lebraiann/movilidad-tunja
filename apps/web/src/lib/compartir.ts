import { useEffect, useRef, useState } from 'react';
import type { Compartido } from '@movilidad/shared';
import { mensajeDe, pedir } from './api';
import { cifrar, crearLlave } from './cifrado';
import { motivoDe } from './ubicacion';

const CADA_MS = 5000;

export interface ViajeCompartido {
  enlace: string | null;
  expiraEn: string | null;
  error: string | null;
  iniciar: (minutos: number) => Promise<void>;
  terminar: () => void;
}

/** Mientras esté activo, envía la posición cifrada. La llave solo existe en el enlace. */
export function useCompartir(): ViajeCompartido {
  const [viaje, setViaje] = useState<(Compartido & { llave: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ultimoEnvio = useRef(0);

  useEffect(() => {
    if (!viaje) return;
    ultimoEnvio.current = 0;
    const vigilancia = navigator.geolocation.watchPosition(
      async ({ coords, timestamp }) => {
        if (Date.now() - ultimoEnvio.current < CADA_MS) return;
        ultimoEnvio.current = Date.now();
        const posicion = {
          lat: coords.latitude,
          lon: coords.longitude,
          precision: Math.round(coords.accuracy),
          hora: timestamp,
        };
        try {
          await pedir(`/compartir/${viaje.id}`, {
            metodo: 'PUT',
            portador: viaje.claveDueno,
            cuerpo: { cifrado: await cifrar(posicion, viaje.llave) },
          });
          setError(null);
        } catch (fallo) {
          setError(mensajeDe(fallo));
        }
      },
      (fallo) => setError(motivoDe(fallo)),
      { enableHighAccuracy: true, maximumAge: CADA_MS },
    );
    const fin = setTimeout(() => setViaje(null), Date.parse(viaje.expiraEn) - Date.now());
    return () => {
      navigator.geolocation.clearWatch(vigilancia);
      clearTimeout(fin);
    };
  }, [viaje]);

  return {
    enlace: viaje && `${location.origin}/seguir#${viaje.id}.${viaje.invitacion}.${viaje.llave}`,
    expiraEn: viaje?.expiraEn ?? null,
    error,
    iniciar: async (minutos) => {
      setError(null);
      try {
        const nuevo = await pedir<Compartido>('/compartir', {
          metodo: 'POST',
          cuerpo: { minutos },
        });
        setViaje({ ...nuevo, llave: crearLlave() });
      } catch (fallo) {
        setError(mensajeDe(fallo));
      }
    },
    terminar: () => {
      if (!viaje) return;
      // Si no hay conexión para borrarlo, el servidor lo borra al vencer.
      pedir(`/compartir/${viaje.id}`, { metodo: 'DELETE', portador: viaje.claveDueno }).catch(
        () => undefined,
      );
      setViaje(null);
    },
  };
}
