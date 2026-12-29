import { useState } from 'react';
import type { CotizacionTaxi } from '@movilidad/shared';
import { mensajeDe, pedir } from '@/lib/api';
import type { Coordenada } from '@/lib/recorrido';
import type { Lugar } from '@/lib/tipos';
import { IconoTaxi } from './iconos';

interface Props {
  origen: Lugar;
  destino: Lugar;
  salida: string;
  alMostrar: (linea: Coordenada[]) => void;
}

const pesos = (valor: number) => `$${valor.toLocaleString('es-CO')}`;

/** Enlace universal documentado por Uber: abre la aplicación, o su web si no está instalada. */
function enlaceUber(origen: Lugar, destino: Lugar): string {
  const datos = new URLSearchParams({
    action: 'setPickup',
    'pickup[latitude]': String(origen.lat),
    'pickup[longitude]': String(origen.lon),
    'pickup[nickname]': origen.nombre,
    'dropoff[latitude]': String(destino.lat),
    'dropoff[longitude]': String(destino.lon),
    'dropoff[nickname]': destino.nombre,
  });
  return `https://m.uber.com/ul/?${datos}`;
}

const enlaceWhatsapp = (origen: Lugar, destino: Lugar) =>
  `https://wa.me/?${new URLSearchParams({
    text: `Hola, necesito un taxi. Recogida: ${origen.nombre} (https://maps.google.com/?q=${origen.lat},${origen.lon}). Destino: ${destino.nombre}.`,
  })}`;

export function Taxi({ origen, destino, salida, alMostrar }: Props) {
  const [porSolicitud, setPorSolicitud] = useState(true);
  const [cotizacion, setCotizacion] = useState<CotizacionTaxi | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cotizar = async (solicitud: boolean) => {
    setPorSolicitud(solicitud);
    setError(null);
    try {
      const nueva = await pedir<CotizacionTaxi>('/viajes/taxi', {
        metodo: 'POST',
        cuerpo: {
          origen: { lat: origen.lat, lon: origen.lon },
          destino: { lat: destino.lat, lon: destino.lon },
          porSolicitud: solicitud,
          ...(salida && { salida: `${salida}:00-05:00` }),
        },
      });
      setCotizacion(nueva);
      alMostrar(nueva.linea);
    } catch (fallo) {
      setError(mensajeDe(fallo));
    }
  };

  if (!cotizacion)
    return (
      <>
        <button
          type="button"
          className="secundario flex items-center justify-center gap-2"
          onClick={() => void cotizar(porSolicitud)}
        >
          <IconoTaxi /> Cuánto vale en taxi
        </button>
        {error && (
          <p role="alert" className="aviso">
            {error}
          </p>
        )}
      </>
    );

  const { minimo, maximo, metros, recargos } = cotizacion;
  return (
    <section aria-label="Taxi" className="entrar rounded-xl border-2 border-borde p-3 text-sm">
      <p className="flex items-center gap-2 text-xl font-extrabold tabular-nums">
        <IconoTaxi />
        {minimo === maximo ? pesos(minimo) : `${pesos(minimo)} a ${pesos(maximo)}`}
      </p>
      <p className="mt-1 leading-snug text-tenue">
        {(metros / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} km
        {recargos.map(({ concepto, valor }) => ` · ${concepto}: ${pesos(valor)}`)}
      </p>
      <label className="mt-2 flex items-center gap-2">
        <input
          type="checkbox"
          checked={porSolicitud}
          onChange={(evento) => void cotizar(evento.target.checked)}
        />
        Lo pido por teléfono o aplicación
      </label>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <a
          className="secundario"
          href={enlaceUber(origen, destino)}
          target="_blank"
          rel="noreferrer"
        >
          Uber
        </a>
        <a className="secundario" href="https://indrive.com/" target="_blank" rel="noreferrer">
          inDrive
        </a>
        <a
          className="secundario"
          href={enlaceWhatsapp(origen, destino)}
          target="_blank"
          rel="noreferrer"
        >
          WhatsApp
        </a>
      </div>
      <p className="mt-2 text-[0.8rem] leading-snug text-tenue">
        Taxi amarillo, con la tarifa del Decreto 590 de 2025. Uber recibe tu origen y destino al
        abrirlo; en inDrive tendrás que escribirlos.
      </p>
    </section>
  );
}
