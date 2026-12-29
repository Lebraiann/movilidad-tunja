'use client';

import { useEffect, useRef, useState } from 'react';
import type { UbicacionCompartida } from '@movilidad/shared';
import { ErrorDeApi, mensajeDe, pedir } from '@/lib/api';
import { descifrar, type Posicion } from '@/lib/cifrado';
import type { MapaSimple } from '@/lib/mapa-simple';

const CADA_MS = 5000;
const GUARDADO = 'viaje-seguido';
const HORA = new Intl.DateTimeFormat('es-CO', { timeStyle: 'medium' });

interface Acceso {
  id: string;
  llave: string;
  claveVisor: string;
}

export function Seguimiento() {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<MapaSimple | null>(null);
  const [acceso, setAcceso] = useState<Acceso | null>(null);
  const [posicion, setPosicion] = useState<Posicion | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  // Un toque, y no la sola visita, gasta el enlace: así no lo consume una vista previa.
  const abrir = async () => {
    const [id, invitacion, llave] = location.hash.slice(1).split('.');
    try {
      if (!id || !invitacion || !llave) {
        // Al recargar, el enlace ya se usó: se sigue con lo guardado en esta pestaña.
        const previo = sessionStorage.getItem(GUARDADO);
        if (previo) return setAcceso(JSON.parse(previo) as Acceso);
        return setAviso('El enlace está incompleto. Pide que te lo envíen de nuevo.');
      }
      const { claveVisor } = await pedir<{ claveVisor: string }>(`/compartir/${id}/abrir`, {
        metodo: 'POST',
        cuerpo: { invitacion },
      });
      const nuevo = { id, llave, claveVisor };
      sessionStorage.setItem(GUARDADO, JSON.stringify(nuevo));
      history.replaceState(null, '', location.pathname);
      setAcceso(nuevo);
    } catch (error) {
      setAviso(mensajeDe(error));
    }
  };

  useEffect(() => {
    if (!acceso) return;
    let vigente = true;
    let espera = 0;
    const consultar = async () => {
      try {
        const { cifrado } = await pedir<UbicacionCompartida>(`/compartir/${acceso.id}`, {
          portador: acceso.claveVisor,
        });
        const nueva = cifrado && (await descifrar(cifrado, acceso.llave));
        if (vigente && nueva) setPosicion(nueva);
        if (vigente) setAviso(null);
      } catch (error) {
        if (!vigente) return;
        setAviso(mensajeDe(error));
        if (error instanceof ErrorDeApi && error.estado === 410) {
          sessionStorage.removeItem(GUARDADO);
          return;
        }
      }
      if (vigente) espera = window.setTimeout(consultar, CADA_MS);
    };
    void consultar();
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [acceso]);

  useEffect(() => {
    if (!posicion) return;
    if (mapa.current) return mapa.current.mover([posicion.lon, posicion.lat]);
    let vigente = true;
    import('@/lib/mapa-simple')
      .then(({ MapaSimple }) => {
        if (vigente && contenedor.current && !mapa.current)
          mapa.current = new MapaSimple(contenedor.current, [posicion.lon, posicion.lat]);
      })
      .catch(() => setAviso('Tu navegador no pudo abrir el mapa.'));
    return () => {
      vigente = false;
    };
  }, [posicion]);
  useEffect(() => () => mapa.current?.destruir(), []);

  return (
    <main className="fixed inset-0">
      <div className="absolute inset-0">
        <div ref={contenedor} className="h-full w-full" role="region" aria-label="Mapa del viaje" />
      </div>
      <section className="papel absolute inset-x-3 bottom-3 rounded-2xl p-5 md:right-auto md:w-[380px]">
        <h1 className="text-xl font-extrabold">Sigue el viaje</h1>
        {!acceso && (
          <>
            <p className="mt-1 mb-3 text-sm">
              Alguien quiere que veas por dónde va. El enlace funciona una sola vez, en este
              dispositivo.
            </p>
            <button type="button" className="principal w-full" onClick={() => void abrir()}>
              Ver ubicación
            </button>
          </>
        )}
        {acceso && (
          <p className="mt-1 text-sm" role="status">
            {posicion
              ? `Actualizado a las ${HORA.format(new Date(posicion.hora))}, con un margen de ${posicion.precision} m.`
              : 'Esperando la primera ubicación…'}
          </p>
        )}
        {aviso && (
          <p role="alert" className="aviso mt-3">
            {aviso}
          </p>
        )}
      </section>
    </main>
  );
}
