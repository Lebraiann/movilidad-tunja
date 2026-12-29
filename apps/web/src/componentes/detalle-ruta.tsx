import type { Coordenada } from '@/lib/recorrido';
import type { HorarioVista, RutaVista, Sentido } from '@/lib/tipos';

interface Props {
  ruta: RutaVista;
  sentido: Sentido;
  alCambiarSentido: (sentido: Sentido) => void;
  alVerPunto: (coordenada: Coordenada) => void;
}

function Horario({ dias, horario }: { dias: string; horario: HorarioVista | null }) {
  return (
    <div>
      <dt className="text-xs text-tenue">{dias}</dt>
      {horario ? (
        <dd className="tabular-nums">
          <span className="block text-lg leading-tight font-bold">
            Cada {horario.frecuenciaMin} min
          </span>
          <span className="text-sm">
            {horario.inicio} a {horario.fin}
          </span>
        </dd>
      ) : (
        <dd className="text-sm font-semibold">Sin servicio reportado</dd>
      )}
    </div>
  );
}

export function DetalleRuta({ ruta, sentido, alCambiarSentido, alVerPunto }: Props) {
  const { puntos, distanciaKm } = ruta[sentido];

  return (
    <article
      aria-label={`Ruta ${ruta.codigo}`}
      className="papel entrar pointer-events-auto mx-4 min-h-0 overflow-y-auto rounded-2xl p-5 md:mx-0 md:shrink-0 md:overflow-visible"
    >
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
            {ruta[opcion].puntos.at(-1)?.nombre}
          </button>
        ))}
      </div>

      <ol key={sentido} className="relative mt-5">
        <span
          aria-hidden
          className="absolute top-4 bottom-4 left-[7px] w-1.5 rounded-full"
          style={{ background: ruta.color }}
        />
        {puntos.map(({ nombre, coordenada }, i) => (
          <li key={nombre} className="entrar" style={{ animationDelay: `${i * 70}ms` }}>
            <button
              type="button"
              onClick={() => alVerPunto(coordenada)}
              className="group flex w-full items-center gap-4 py-1.5 text-left font-semibold"
            >
              <span
                aria-hidden
                className="relative size-5 shrink-0 rounded-full border-4 bg-papel transition-transform group-hover:scale-125"
                style={{ borderColor: ruta.color }}
              />
              <span className="decoration-2 underline-offset-4 group-hover:underline">
                {nombre}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-borde pt-4">
        <Horario dias="Lunes a sábado" horario={ruta.lunesASabado} />
        <Horario dias="Domingos y festivos" horario={ruta.domingosYFestivos} />
      </dl>

      <p className="mt-4 text-[0.8rem] leading-snug text-tenue">
        Unos {ruta.tiempoADestinoMin} minutos y {distanciaKm.toLocaleString('es-CO')} km de punta a
        punta. Recorrido estimado con datos de la Alcaldía de 2022: confírmalo antes de viajar.
      </p>
    </article>
  );
}
