import { useCallback, useEffect, useState } from 'react';
import type { Usuario } from '@movilidad/shared';
import { ErrorDeApi, haySesion, marcarSesion, pedir } from './api';

export interface Sesion {
  usuario: Usuario | null;
  /** Después de entrar, o si cambió algo de la cuenta. */
  abrir: () => Promise<void>;
  cerrar: () => Promise<void>;
  /** La cuenta se borró: no queda sesión que cerrar. */
  olvidar: () => void;
}

export function useSesion(): Sesion {
  const [usuario, setUsuario] = useState<Usuario | null>(null);

  const consultar = useCallback(async () => {
    try {
      setUsuario(await pedir<Usuario>('/cuenta'));
    } catch (error) {
      // Sin conexión la sesión sigue abierta; solo se cierra si el servidor la rechaza.
      if (error instanceof ErrorDeApi && error.estado === 401) {
        marcarSesion(false);
        setUsuario(null);
      }
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- cambia al responder la API
    if (haySesion()) void consultar();
  }, [consultar]);

  const olvidar = () => {
    marcarSesion(false);
    setUsuario(null);
  };
  return {
    usuario,
    abrir: () => {
      marcarSesion(true);
      return consultar();
    },
    cerrar: async () => {
      await pedir('/cuenta/salir', { metodo: 'POST' });
      olvidar();
    },
    olvidar,
  };
}
