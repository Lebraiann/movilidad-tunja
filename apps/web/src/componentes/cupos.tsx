import { useCallback, useEffect, useState } from 'react';
import {
  UNIVERSIDADES,
  type Cupo,
  type SolicitudCupo,
  type Universidad,
  type Usuario,
} from '@movilidad/shared';
import { mensajeDe, pedir } from '@/lib/api';
import type { Coordenada } from '@/lib/recorrido';
import type { Lugar } from '@/lib/tipos';
import { BuscadorPunto } from './buscador-punto';

interface Props {
  usuario: Usuario | null;
  /** Cambia cuando el servidor avisa que hay novedades. */
  novedad: number;
  alEntrar: () => void;
  alEscogerEnMapa: (recibir: (lugar: Lugar) => void) => void;
  alVer: (coordenada: Coordenada) => void;
}

const universidades = Object.entries(UNIVERSIDADES) as [Universidad, { nombre: string }][];
const FECHA = new Intl.DateTimeFormat('es-CO', {
  weekday: 'short',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/Bogota',
});
const ESTADOS: Record<SolicitudCupo['estado'], string> = {
  pendiente: 'Esperando respuesta',
  aceptada: 'Aceptada',
  rechazada: 'No hubo cupo',
};

export function Cupos({ usuario, novedad, alEntrar, alEscogerEnMapa, alVer }: Props) {
  const permitido = usuario?.rol === 'conductor_verificado' || usuario?.rol === 'admin';
  const [cupos, setCupos] = useState<Cupo[]>([]);
  const [filtro, setFiltro] = useState<Universidad | ''>('');
  const [publicando, setPublicando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(
    () =>
      pedir<Cupo[]>('/carpool')
        .then(setCupos)
        .catch((fallo: unknown) => setError(mensajeDe(fallo))),
    [],
  );
  useEffect(() => {
    if (permitido) void recargar();
  }, [permitido, recargar, novedad]);

  const hacer = async (ruta: string, metodo: 'POST' | 'PATCH' | 'DELETE', cuerpo?: unknown) => {
    setError(null);
    try {
      await pedir(ruta, { metodo, cuerpo });
      setPublicando(false);
    } catch (fallo) {
      setError(mensajeDe(fallo));
    }
    await recargar();
  };

  if (!permitido)
    return (
      <div className="flex flex-col gap-3 text-sm">
        <p>
          Comparte carro con otros estudiantes hacia tu universidad. Solo para cuentas con correo
          institucional <strong>.edu.co</strong> verificado.
        </p>
        {!usuario && (
          <button type="button" className="principal" onClick={alEntrar}>
            Entrar con mi correo .edu.co
          </button>
        )}
      </div>
    );

  const visibles = cupos.filter((c) => c.esMio || !filtro || c.universidad === filtro);
  return (
    <div className="flex flex-col gap-4">
      {publicando ? (
        <Publicar
          alEscogerEnMapa={alEscogerEnMapa}
          alCancelar={() => setPublicando(false)}
          alPublicar={(cuerpo) => hacer('/carpool', 'POST', cuerpo)}
        />
      ) : (
        <div className="flex gap-2">
          <select
            aria-label="Universidad"
            className="campo"
            value={filtro}
            onChange={(evento) => setFiltro(evento.target.value as Universidad | '')}
          >
            <option value="">Todas las universidades</option>
            {universidades.map(([id, { nombre }]) => (
              <option key={id} value={id}>
                {nombre}
              </option>
            ))}
          </select>
          <button type="button" className="principal px-4" onClick={() => setPublicando(true)}>
            Ofrecer
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="aviso">
          {error}
        </p>
      )}
      {visibles.length === 0 && <p className="text-sm text-tenue">No hay cupos publicados.</p>}
      <ul className="flex flex-col gap-2">
        {visibles.map((cupo) => {
          const { nombre } = UNIVERSIDADES[cupo.universidad];
          const [propia] = cupo.solicitudes;
          return (
            <li
              key={cupo.id}
              className="entrar rounded-xl border-2 border-borde p-3 text-sm leading-snug"
            >
              <p className="flex items-baseline justify-between gap-2">
                <strong className="text-base">
                  {cupo.haciaUniversidad ? 'Hacia' : 'Desde'} {nombre}
                </strong>
                <span className="tabular-nums">{FECHA.format(new Date(cupo.salida))}</span>
              </p>
              <p className="text-tenue">
                {cupo.esMio ? 'Tu viaje' : cupo.conductor} ·{' '}
                {cupo.cupos === 1 ? '1 cupo' : `${cupo.cupos} cupos`} ·{' '}
                <button
                  type="button"
                  className="underline underline-offset-2"
                  onClick={() => alVer([cupo.punto.lon, cupo.punto.lat])}
                >
                  ver {cupo.haciaUniversidad ? 'de dónde sale' : 'a dónde va'}
                </button>
              </p>

              {cupo.esMio ? (
                <>
                  {cupo.solicitudes.map((s) => (
                    <div key={s.id} className="mt-2 flex items-center gap-2">
                      <span className="flex-1">
                        <strong>{s.nombre}</strong>{' '}
                        {s.contacto ?? (s.estado === 'rechazada' ? '(rechazada)' : '')}
                      </span>
                      {s.estado === 'pendiente' &&
                        [true, false].map((aceptar) => (
                          <button
                            key={String(aceptar)}
                            type="button"
                            className="secundario"
                            onClick={() =>
                              void hacer(`/carpool/solicitudes/${s.id}`, 'PATCH', { aceptar })
                            }
                          >
                            {aceptar ? 'Aceptar' : 'Rechazar'}
                          </button>
                        ))}
                    </div>
                  ))}
                  <button
                    type="button"
                    className="secundario mt-2"
                    onClick={() => void hacer(`/carpool/${cupo.id}`, 'DELETE')}
                  >
                    Cancelar viaje
                  </button>
                </>
              ) : propia ? (
                <p className="mt-2 font-semibold">
                  {ESTADOS[propia.estado]}
                  {propia.contacto && `. Escríbele a ${propia.contacto}`}
                </p>
              ) : (
                <button
                  type="button"
                  disabled={cupo.cupos === 0}
                  className="secundario mt-2"
                  onClick={() => void hacer(`/carpool/${cupo.id}/solicitudes`, 'POST')}
                >
                  {cupo.cupos === 0 ? 'Sin cupos' : 'Pedir cupo'}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-[0.8rem] leading-snug text-tenue">
        Los correos se comparten solo cuando el conductor acepta. Es un favor entre compañeros: no
        se cobra.
      </p>
    </div>
  );
}

interface PropsPublicar {
  alEscogerEnMapa: Props['alEscogerEnMapa'];
  alCancelar: () => void;
  alPublicar: (cuerpo: object) => Promise<void>;
}

function Publicar({ alEscogerEnMapa, alCancelar, alPublicar }: PropsPublicar) {
  const [punto, setPunto] = useState<Lugar | null>(null);
  const [hacia, setHacia] = useState(true);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(evento) => {
        evento.preventDefault();
        if (!punto) return;
        const datos = new FormData(evento.currentTarget);
        void alPublicar({
          universidad: datos.get('universidad'),
          haciaUniversidad: hacia,
          punto: { lat: punto.lat, lon: punto.lon },
          salida: `${String(datos.get('salida'))}:00-05:00`,
          cupos: Number(datos.get('cupos')),
        });
      }}
    >
      <div role="group" aria-label="Sentido" className="grid grid-cols-2 gap-2">
        {[true, false].map((opcion) => (
          <button
            key={String(opcion)}
            type="button"
            aria-pressed={hacia === opcion}
            onClick={() => setHacia(opcion)}
            className="rounded-lg border-2 border-borde px-3 py-2 text-sm font-semibold aria-pressed:border-tinta"
          >
            {opcion ? 'Voy a la U' : 'Salgo de la U'}
          </button>
        ))}
      </div>
      <select name="universidad" aria-label="Universidad" className="campo">
        {universidades.map(([id, { nombre }]) => (
          <option key={id} value={id}>
            {nombre}
          </option>
        ))}
      </select>
      <BuscadorPunto
        etiqueta={hacia ? '¿De dónde sales?' : '¿A dónde vas?'}
        valor={punto}
        alCambiar={setPunto}
        alEscogerEnMapa={alEscogerEnMapa}
      />
      <div className="flex gap-2">
        <input
          name="salida"
          type="datetime-local"
          required
          aria-label="Hora de salida"
          className="campo"
        />
        <select name="cupos" aria-label="Cupos" className="campo w-auto!">
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n === 1 ? '1 cupo' : `${n} cupos`}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="submit" disabled={!punto} className="principal">
          Publicar
        </button>
        <button type="button" className="secundario" onClick={alCancelar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
