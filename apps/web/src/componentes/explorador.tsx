'use client';

import { tarifaBus } from '@movilidad/shared';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Escena } from '@/lib/escena';
import { guardarTema, useMinuto, useTema } from '@/lib/navegador';
import type { RutaVista, Sentido } from '@/lib/tipos';
import { DetalleRuta } from './detalle-ruta';
import { IconoBus, IconoLuna, IconoPausa, IconoReproducir, IconoSol } from './iconos';

const BOTON =
  'papel flex h-11 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold active:scale-95';

export function Explorador({ rutas }: { rutas: RutaVista[] }) {
  const contenedor = useRef<HTMLDivElement>(null);
  const tablas = useRef<HTMLDivElement>(null);
  const [escena, setEscena] = useState<Escena | null>(null);
  const [fallo, setFallo] = useState(false);
  const [codigo, setCodigo] = useState<string | null>(null);
  const [sentido, setSentido] = useState<Sentido>('ida');
  const [enMovimiento, setEnMovimiento] = useState(true);
  const [aBordo, setABordo] = useState(false);
  const tema = useTema();
  const minuto = useMinuto();
  const activa = rutas.find((ruta) => ruta.codigo === codigo);

  const elegir = (nuevo: string | null) => {
    setCodigo(nuevo);
    setSentido('ida');
    setABordo(false);
    history.replaceState(null, '', nuevo ? `#${nuevo}` : location.pathname);
  };

  useEffect(() => {
    let vigente = true;
    let creada: Escena | undefined;

    // El motor 3D pesa; se carga después de mostrar las rutas.
    import('@/lib/escena')
      .then(({ Escena }) => {
        if (!vigente || !contenedor.current) return;
        const menosMovimiento = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const escena = new Escena(contenedor.current, rutas, {
          tema: document.documentElement.dataset['tema'] === 'oscuro' ? 'oscuro' : 'claro',
          menosMovimiento,
          alListo: () => {
            setEnMovimiento(!menosMovimiento);
            const enlazada = rutas.find((ruta) => `#${ruta.codigo}` === location.hash);
            if (enlazada) setCodigo(enlazada.codigo);
            setEscena(escena);
          },
          alElegir: (elegida) => {
            setCodigo(elegida);
            setSentido('ida');
            history.replaceState(null, '', `#${elegida}`);
          },
          alBajarse: () => setABordo(false),
        });
        creada = escena;
      })
      .catch(() => vigente && setFallo(true));

    return () => {
      vigente = false;
      creada?.destruir();
    };
  }, [rutas]);

  useEffect(() => escena?.elegir(codigo, sentido), [escena, codigo, sentido]);
  useEffect(() => escena?.cambiarTema(tema), [escena, tema]);
  useEffect(() => escena?.mover(enMovimiento), [escena, enMovimiento]);
  useEffect(() => escena?.abordar(aBordo), [escena, aBordo]);

  // En celular las tablas van en fila: la elegida, también desde el mapa o un enlace, queda a la vista.
  useEffect(() => {
    tablas.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [codigo]);

  return (
    <main className="fixed inset-0">
      <div className="absolute inset-0">
        <div
          ref={contenedor}
          className="mapa h-full w-full"
          data-listo={escena !== null}
          role="region"
          aria-label="Mapa 3D de Tunja con las rutas de bus"
        />
      </div>

      {!escena && (
        <p className="pointer-events-none absolute inset-x-6 top-1/3 text-center font-semibold text-tenue md:left-[430px]">
          {fallo
            ? 'Tu navegador no pudo abrir el mapa 3D. Aun así puedes consultar las rutas.'
            : 'Levantando las montañas…'}
        </p>
      )}

      <section
        aria-label="Rutas"
        className="panel pointer-events-none absolute inset-x-0 bottom-0 flex max-h-[50dvh] flex-col gap-3 md:inset-y-0 md:right-auto md:max-h-none md:w-[400px] md:overflow-y-auto md:p-5"
      >
        <header className="papel pointer-events-auto hidden shrink-0 rounded-2xl px-5 py-4 md:block">
          <h1 className="text-[1.7rem] leading-none font-extrabold tracking-tight [font-stretch:112%]">
            Movilidad Tunja
          </h1>
          <p className="mt-2 text-sm text-tenue">Elige una ruta y mira por dónde pasa.</p>
        </header>

        <div
          ref={tablas}
          className="tablas pointer-events-auto flex shrink-0 snap-x gap-3 overflow-x-auto px-4 pt-3 pb-1 md:flex-col md:overflow-visible md:p-0"
        >
          {rutas.map((ruta, i) => (
            <button
              key={ruta.codigo}
              type="button"
              aria-pressed={ruta.codigo === codigo}
              onClick={() => elegir(ruta.codigo === codigo ? null : ruta.codigo)}
              style={
                {
                  '--placa': ruta.color,
                  '--placa-texto': ruta.colorTexto,
                  animationDelay: `${150 + i * 110}ms`,
                } as CSSProperties
              }
              className="tabla flex w-[270px] shrink-0 snap-center items-center gap-4 rounded-xl px-4 py-3 text-left md:w-full"
            >
              <span className="tabla-codigo text-[2.6rem] leading-none">{ruta.codigo}</span>
              <span className="tabla-destinos min-w-0 text-[1.05rem] leading-[1.15]">
                <span className="block truncate">{ruta.ida.puntos[0]?.nombre}</span>
                <span className="block truncate">{ruta.ida.puntos.at(-1)?.nombre}</span>
              </span>
            </button>
          ))}
        </div>

        {activa && (
          <DetalleRuta
            key={activa.codigo}
            ruta={activa}
            sentido={sentido}
            alCambiarSentido={setSentido}
            alVerPunto={(coordenada) => {
              setABordo(false);
              escena?.verPunto(coordenada);
            }}
          />
        )}

        <footer className="papel pointer-events-auto shrink-0 rounded-t-2xl px-5 py-3 text-[0.8rem] leading-snug text-tenue md:mt-auto md:rounded-2xl">
          {minuto !== null && (
            <strong className="font-bold text-tinta">
              Pasaje a esta hora: ${tarifaBus(new Date(minuto * 60_000)).toLocaleString('es-CO')}
              .{' '}
            </strong>
          )}
          Los buses del mapa son una simulación, no su ubicación real.
        </footer>
      </section>

      <div className="absolute top-3 left-3 flex flex-wrap gap-2 md:top-auto md:right-5 md:bottom-10 md:left-auto">
        {activa && escena && (
          <button
            type="button"
            className={`${BOTON} entrar`}
            aria-pressed={aBordo}
            onClick={() => {
              setEnMovimiento(true);
              setABordo(!aBordo);
            }}
          >
            <IconoBus />
            {aBordo ? 'Bajarme' : 'Subirme al bus'}
          </button>
        )}
        <button
          type="button"
          className={BOTON}
          aria-label={enMovimiento ? 'Pausar los buses' : 'Mover los buses'}
          onClick={() => setEnMovimiento(!enMovimiento)}
        >
          {enMovimiento ? <IconoPausa /> : <IconoReproducir />}
        </button>
        <button
          type="button"
          className={BOTON}
          aria-label={tema === 'oscuro' ? 'Usar tema claro' : 'Usar tema oscuro'}
          onClick={() => guardarTema(tema === 'oscuro' ? 'claro' : 'oscuro')}
        >
          {tema === 'oscuro' ? <IconoSol /> : <IconoLuna />}
        </button>
      </div>
    </main>
  );
}
