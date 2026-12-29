import { useEffect, useState } from 'react';
import { estadoServicio, type OpcionViaje, type Plan } from '@movilidad/shared';
import { mensajeDe, pedir } from '@/lib/api';
import {
  borrarGuardado,
  claveDe,
  guardarViaje,
  leerGuardados,
  type ViajeGuardado,
} from '@/lib/guardados';
import type { Lugar, RutaVista, ViajeEnMapa } from '@/lib/tipos';
import { BuscadorPunto } from './buscador-punto';
import { IconoCambiar, IconoCaminar, IconoCerrar } from './iconos';
import { Placa } from './placa';
import { Taxi } from './taxi';

export interface Extremos {
  origen: Lugar | null;
  destino: Lugar | null;
}

interface Props {
  rutas: RutaVista[];
  extremos: Extremos;
  alCambiarExtremos: (extremos: Extremos) => void;
  alEscogerEnMapa: (recibir: (lugar: Lugar) => void) => void;
  alMostrar: (viaje: ViajeEnMapa | null) => void;
  ahora: Date | null;
}

const AVISOS = {
  normal: null,
  'baja-frecuencia':
    'A esta hora pasan menos buses. Ten a la mano un taxi por si se demora más de lo normal.',
  'sin-servicio':
    'A esta hora no salen buses: el servicio va de 5:30 a. m. a 10:00 p. m. Mira el taxi.',
};

const pesos = (valor: number) => `$${valor.toLocaleString('es-CO')}`;

const paraMapa = ({ tramos }: OpcionViaje): ViajeEnMapa => ({
  tramos: tramos.map((t) => ({
    modo: t.modo,
    linea: t.linea,
    ...(t.modo === 'bus' && { ruta: t.ruta }),
  })),
});

export function Viajar(props: Props) {
  const { rutas, extremos, alCambiarExtremos, alEscogerEnMapa, alMostrar, ahora } = props;
  const { origen, destino } = extremos;
  const [plan, setPlan] = useState<Plan | null>(null);
  const [elegida, setElegida] = useState(0);
  const [salida, setSalida] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardados, setGuardados] = useState<ViajeGuardado[]>([]);

  const releer = () =>
    leerGuardados()
      .then(setGuardados)
      // Sin IndexedDB (navegación privada) simplemente no hay viajes guardados.
      .catch(() => undefined);
  useEffect(() => void releer(), []);

  const mostrar = (nuevo: Plan, indice = 0) => {
    setPlan(nuevo);
    setElegida(indice);
    const opcion = nuevo.opciones[indice];
    alMostrar(opcion ? paraMapa(opcion) : null);
  };
  const cambiar = (nuevos: Extremos) => {
    alCambiarExtremos(nuevos);
    setPlan(null);
    setError(null);
    alMostrar(null);
  };

  const buscar = async () => {
    if (!origen || !destino) return;
    setBuscando(true);
    setError(null);
    try {
      const punto = ({ lat, lon }: Lugar) => ({ lat, lon });
      mostrar(
        await pedir<Plan>('/viajes/planear', {
          metodo: 'POST',
          cuerpo: {
            origen: punto(origen),
            destino: punto(destino),
            // El campo no trae zona horaria; Colombia siempre es UTC-5.
            ...(salida && { salida: `${salida}:00-05:00` }),
          },
        }),
      );
    } catch (fallo) {
      setError(mensajeDe(fallo));
    } finally {
      setBuscando(false);
    }
  };

  const clave = origen && destino && claveDe(origen, destino);
  const yaGuardado = guardados.some(({ id }) => id === clave);
  const servicio = plan?.servicio ?? (ahora ? estadoServicio(ahora) : 'normal');
  const buses = plan?.opciones.filter((o) => o.tramos.some((t) => t.modo === 'bus')) ?? [];

  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-col gap-2"
        onSubmit={(evento) => {
          evento.preventDefault();
          void buscar();
        }}
      >
        <div className="flex items-center gap-1">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <BuscadorPunto
              etiqueta="¿Dónde estás?"
              valor={origen}
              alCambiar={(lugar) => cambiar({ origen: lugar, destino })}
              alEscogerEnMapa={alEscogerEnMapa}
            />
            <BuscadorPunto
              etiqueta="¿A dónde vas?"
              valor={destino}
              alCambiar={(lugar) => cambiar({ origen, destino: lugar })}
              alEscogerEnMapa={alEscogerEnMapa}
            />
          </div>
          <button
            type="button"
            aria-label="Intercambiar origen y destino"
            className="rounded-lg p-2 active:scale-90"
            onClick={() => cambiar({ origen: destino, destino: origen })}
          >
            <IconoCambiar />
          </button>
        </div>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span className="shrink-0">
            Salida <span className="text-tenue">(vacío: ahora)</span>
          </span>
          <input
            type="datetime-local"
            value={salida}
            onChange={(evento) => setSalida(evento.target.value)}
            className="campo w-auto! min-w-0 px-2! text-sm!"
          />
        </label>
        <button type="submit" disabled={!origen || !destino || buscando} className="principal">
          {buscando ? 'Buscando…' : 'Cómo llegar'}
        </button>
      </form>

      {error && (
        <p role="alert" className="aviso">
          {error}
        </p>
      )}
      {AVISOS[servicio] && <p className="aviso">{AVISOS[servicio]}</p>}

      {plan && (
        <section aria-label="Opciones de viaje" className="flex flex-col gap-2">
          {buses.length === 0 && (
            <p className="text-sm">
              No encontramos buses que unan esos puntos a menos de un kilómetro a pie.
            </p>
          )}
          {plan.opciones.map((opcion, i) => (
            <Opcion
              key={i}
              opcion={opcion}
              rutas={rutas}
              pasaje={plan.pasaje}
              abierta={i === elegida}
              alAbrir={() => mostrar(plan, i)}
            />
          ))}
          <p className="text-[0.8rem] leading-snug text-tenue">
            Los tiempos son estimados. No hay paraderos oficiales publicados: haz la seña donde el
            bus pueda parar.
          </p>
          {origen && destino && buses.length > 0 && (
            <button
              type="button"
              disabled={yaGuardado}
              className="secundario"
              onClick={() =>
                guardarViaje({ origen, destino, plan })
                  .then(releer)
                  .catch((fallo: Error) => setError(fallo.message))
              }
            >
              {yaGuardado ? 'Guardado en este equipo' : 'Guardar para verlo sin conexión'}
            </button>
          )}
        </section>
      )}

      {plan && origen && destino && (
        <Taxi
          origen={origen}
          destino={destino}
          salida={salida}
          alMostrar={(linea) => alMostrar({ tramos: [{ modo: 'taxi', linea }] })}
        />
      )}

      {!plan && guardados.length > 0 && (
        <section>
          <h2 className="mb-1 font-bold">Viajes guardados</h2>
          <ul>
            {guardados.map((viaje) => (
              <li key={viaje.id} className="flex items-center">
                <button
                  type="button"
                  className="fila min-w-0 flex-1 rounded-lg px-2 py-2 text-left text-sm leading-tight"
                  onClick={() => {
                    alCambiarExtremos({ origen: viaje.origen, destino: viaje.destino });
                    mostrar(viaje.plan);
                  }}
                >
                  <span className="block truncate">{viaje.origen.nombre}</span>
                  <span className="block truncate font-semibold">{viaje.destino.nombre}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Borrar viaje a ${viaje.destino.nombre}`}
                  className="rounded-lg p-2 text-tenue"
                  onClick={() => void borrarGuardado(viaje.id).then(releer)}
                >
                  <IconoCerrar />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

interface PropsOpcion {
  opcion: OpcionViaje;
  rutas: RutaVista[];
  pasaje: number;
  abierta: boolean;
  alAbrir: () => void;
}

function Opcion({ opcion, rutas, pasaje, abierta, alAbrir }: PropsOpcion) {
  const buses = opcion.tramos.filter((t) => t.modo === 'bus');
  return (
    <article className="opcion entrar rounded-xl border-2 p-3" data-abierta={abierta}>
      <button
        type="button"
        aria-expanded={abierta}
        onClick={alAbrir}
        className="flex w-full items-center gap-2 text-left"
      >
        {buses.length === 0 && <IconoCaminar />}
        {buses.map(({ ruta }) => (
          <Placa key={ruta} {...rutas.find((r) => r.codigo === ruta)!} />
        ))}
        <span className="ml-auto text-right leading-tight">
          <span className="block text-xl font-extrabold tabular-nums">{opcion.minutos} min</span>
          <span className="block text-xs text-tenue tabular-nums">
            {buses.length > 0 ? pesos(pasaje * buses.length) : 'Gratis'}
          </span>
        </span>
      </button>
      {abierta && (
        <ol className="mt-3 flex flex-col gap-2 border-t border-borde pt-3 text-sm leading-snug">
          {opcion.tramos.map((tramo, i) => (
            <li key={i}>
              {tramo.modo === 'caminar' ? (
                <>
                  Camina {tramo.metros.toLocaleString('es-CO')} m{' '}
                  <span className="text-tenue">({tramo.minutos} min)</span>
                </>
              ) : (
                <>
                  Toma la <strong>{tramo.ruta}</strong> por <strong>{tramo.subida}</strong> y bájate
                  por <strong>{tramo.bajada}</strong>{' '}
                  <span className="text-tenue">
                    (espera de unos {tramo.esperaMin} min, viaje de {tramo.minutos} min)
                  </span>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
