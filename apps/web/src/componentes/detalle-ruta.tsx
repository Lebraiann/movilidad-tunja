import type { Coordenada } from '@/lib/recorrido';
import type { RedDeRutas, RutaVista, Sentido } from '@/lib/tipos';

interface Props {
  ruta: RutaVista;
  horario: RedDeRutas['horario'];
  sentido: Sentido;
  alCambiarSentido: (sentido: Sentido) => void;
  alVerPunto: (coordenada: Coordenada) => void;
}

export function DetalleRuta({ ruta, horario, sentido, alCambiarSentido, alVerPunto }: Props) {
  const { pasos, distanciaKm, duracionMin } = ruta[sentido];

  return (
    <div className="entrar">
      <div role="group" aria-label="Sentido" className="grid grid-cols-2 gap-1.5">
        {(['ida', 'vuelta'] as const).map((opcion) => (
          <button
            key={opcion}
            type="button"
            aria-pressed={opcion === sentido}
            onClick={() => alCambiarSentido(opcion)}
            className="rounded-lg border-2 border-borde px-3 py-2 text-left text-sm leading-tight font-semibold aria-pressed:border-tinta"
          >
            <span className="block text-xs font-normal text-tenue">Hacia</span>
            {ruta[opcion].destino}
          </button>
        ))}
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <dt className="text-xs text-tenue">Pasa cada</dt>
          <dd className="text-lg leading-tight font-bold tabular-nums">
            {ruta.frecuenciaMin.join(' a ')} min
          </dd>
        </div>
        <div>
          <dt className="text-xs text-tenue">Salidas</dt>
          <dd className="text-lg leading-tight font-bold tabular-nums">
            {horario.inicio} a {horario.fin}
          </dd>
        </div>
      </dl>
      <p className="mt-2 text-[0.8rem] leading-snug text-tenue">
        Frecuencia entre semana. Sábados, domingos y festivos puede tardar más.
      </p>

      <ol key={sentido} className="relative mt-4">
        <span
          aria-hidden
          className="absolute top-4 bottom-4 left-[7px] w-1.5 rounded-full"
          style={{ background: ruta.color }}
        />
        {pasos.map(({ nombre, esLugar, coordenada }, i) => {
          const destacado = esLugar || i === 0 || i === pasos.length - 1;
          return (
            <li key={i} className="entrar" style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}>
              <button
                type="button"
                onClick={() => alVerPunto(coordenada)}
                className={`group flex w-full items-center gap-4 py-1 text-left ${destacado ? 'font-semibold' : 'text-sm text-tenue'}`}
              >
                <span aria-hidden className="grid size-5 shrink-0 place-items-center">
                  <span
                    className={`relative rounded-full bg-papel transition-transform group-hover:scale-125 ${destacado ? 'size-5 border-4' : 'size-2'}`}
                    style={{ borderColor: ruta.color }}
                  />
                </span>
                <span className="decoration-2 underline-offset-4 group-hover:underline">
                  {nombre}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <p className="mt-4 border-t border-borde pt-3 text-[0.8rem] leading-snug text-tenue">
        Unos {duracionMin} minutos y {distanciaKm.toLocaleString('es-CO')} km de punta a punta.
        Recorrido estimado a partir de las calles que nombra el Decreto 0086 de 2026: puede variar.
      </p>
    </div>
  );
}
