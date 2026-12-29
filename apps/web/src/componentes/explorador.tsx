'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { tarifaBus } from '@movilidad/shared';
import { useCompartir } from '@/lib/compartir';
import type { Escena } from '@/lib/escena';
import { guardarTema, useMinuto, useTema } from '@/lib/navegador';
import type { Coordenada } from '@/lib/recorrido';
import { TIPOS, useReportes } from '@/lib/reportes';
import { useSesion } from '@/lib/sesion';
import { useEnLinea, useSinConexion } from '@/lib/sin-conexion';
import { useTiempoReal } from '@/lib/tiempo-real';
import type { Lugar, Marca, RedDeRutas, Sentido, ViajeEnMapa } from '@/lib/tipos';
import { Avisos } from './avisos';
import { CompartirViaje } from './compartir-viaje';
import { Cuenta } from './cuenta';
import { Cupos } from './cupos';
import { DetalleRuta } from './detalle-ruta';
import {
  IconoAtras,
  IconoBus,
  IconoLuna,
  IconoPausa,
  IconoPersona,
  IconoReproducir,
  IconoSol,
} from './iconos';
import { ListaRutas } from './lista-rutas';
import { Placa } from './placa';
import { Viajar, type Extremos } from './viajar';

const BOTON =
  'papel flex h-11 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold active:scale-95';

const PESTANAS = { viajar: 'Viajar', rutas: 'Rutas', avisos: 'Avisos', cupos: 'Cupos U' };
type Pestana = keyof typeof PESTANAS;

export function Explorador({ red }: { red: RedDeRutas }) {
  const { rutas } = red;
  const contenedor = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [escena, setEscena] = useState<Escena | null>(null);
  const [fallo, setFallo] = useState(false);
  const [pestana, setPestana] = useState<Pestana>('viajar');
  const [codigo, setCodigo] = useState<string | null>(null);
  const [sentido, setSentido] = useState<Sentido>('ida');
  const [enMovimiento, setEnMovimiento] = useState(true);
  const [aBordo, setABordo] = useState(false);
  const [extremos, setExtremos] = useState<Extremos>({ origen: null, destino: null });
  const [viaje, setViaje] = useState<ViajeEnMapa | null>(null);
  const [recibirPunto, setRecibirPunto] = useState<((lugar: Lugar) => void) | null>(null);
  const [tocado, setTocado] = useState<Coordenada | null>(null);
  const [cuentaAbierta, setCuentaAbierta] = useState(false);
  const [novedadCupos, setNovedadCupos] = useState(0);

  const tema = useTema();
  const minuto = useMinuto();
  const ahora = useMemo(() => (minuto === null ? null : new Date(minuto * 60_000)), [minuto]);
  const enLinea = useEnLinea();
  const sesion = useSesion();
  const compartido = useCompartir();
  const { reportes, recargar, poner, quitar } = useReportes();
  useSinConexion(escena !== null);
  useTiempoReal(sesion.usuario?.id ?? null, {
    // También al reconectar, para no perder lo ocurrido sin conexión.
    connect: () => void recargar(),
    reporte: poner,
    'reporte-retirado': quitar,
    'cupo-nuevo': () => setNovedadCupos((n) => n + 1),
    'cupo-actualizado': () => setNovedadCupos((n) => n + 1),
  });

  const activa = pestana === 'rutas' ? rutas.find((ruta) => ruta.codigo === codigo) : undefined;

  const elegir = (nuevo: string | null) => {
    setCodigo(nuevo);
    setSentido('ida');
    setABordo(false);
    history.replaceState(null, '', nuevo ? `#${nuevo}` : location.pathname);
  };
  const cambiarPestana = (nueva: Pestana) => {
    setPestana(nueva);
    setRecibirPunto(null);
    elegir(null);
  };
  const escogerEnMapa = (recibir: (lugar: Lugar) => void) => setRecibirPunto(() => recibir);

  useEffect(() => {
    let vigente = true;
    let creada: Escena | undefined;

    // El motor 3D pesa; se carga después de mostrar el panel.
    import('@/lib/escena')
      .then(({ Escena }) => {
        if (!vigente || !contenedor.current) return;
        const menosMovimiento = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const abrirRuta = (elegida: string) => {
          setPestana('rutas');
          setCodigo(elegida);
          setSentido('ida');
          history.replaceState(null, '', `#${elegida}`);
        };
        const escena = new Escena(contenedor.current, rutas, {
          tema: document.documentElement.dataset['tema'] === 'oscuro' ? 'oscuro' : 'claro',
          menosMovimiento,
          alListo: () => {
            setEnMovimiento(!menosMovimiento);
            const enlazada = rutas.find((ruta) => `#${ruta.codigo}` === location.hash);
            if (enlazada) abrirRuta(enlazada.codigo);
            setEscena(escena);
          },
          alElegir: abrirRuta,
          alBajarse: () => setABordo(false),
          alTocar: setTocado,
        });
        creada = escena;
      })
      .catch(() => vigente && setFallo(true));

    return () => {
      vigente = false;
      creada?.destruir();
    };
  }, [rutas]);

  const visible = activa?.codigo ?? null;
  useEffect(() => escena?.elegir(visible, sentido), [escena, visible, sentido]);
  useEffect(() => escena?.cambiarTema(tema), [escena, tema]);
  useEffect(() => escena?.mover(enMovimiento), [escena, enMovimiento]);
  useEffect(() => escena?.abordar(aBordo), [escena, aBordo]);
  useEffect(() => escena?.escoger(recibirPunto !== null), [escena, recibirPunto]);
  useEffect(
    () => escena?.mostrarViaje(pestana === 'viajar' ? viaje : null),
    [escena, pestana, viaje],
  );
  useEffect(() => {
    // Con llaves: en navegadores recientes scrollTo devuelve una promesa.
    void panel.current?.scrollTo({ top: 0 });
  }, [pestana, visible]);

  // El mapa avisa el toque; aquí se entrega a quien lo pidió.
  if (tocado) {
    setTocado(null);
    if (recibirPunto) {
      setRecibirPunto(null);
      recibirPunto({ nombre: 'Punto en el mapa', lon: tocado[0], lat: tocado[1] });
    }
  }

  const marcas = useMemo<Marca[]>(() => {
    const deReportes = reportes.map(({ punto, tipo, ruta }): Marca => ({
      coordenada: [punto.lon, punto.lat],
      clase: `marca-${tipo}`,
      texto: TIPOS[tipo].corto,
      nombre: `${TIPOS[tipo].nombre}${ruta ? `, ${ruta}` : ''}. Ver avisos`,
      alTocar: () => setPestana('avisos'),
    }));
    if (pestana !== 'viajar') return deReportes;
    const extremo = (lugar: Lugar | null, clase: string, texto: string): Marca[] =>
      lugar ? [{ coordenada: [lugar.lon, lugar.lat], clase, texto, nombre: lugar.nombre }] : [];
    return [
      ...deReportes,
      ...extremo(extremos.origen, 'marca-origen', 'A'),
      ...extremo(extremos.destino, 'marca-destino', 'B'),
    ];
  }, [reportes, extremos, pestana]);
  useEffect(() => escena?.marcar(marcas), [escena, marcas]);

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
        <p className="pointer-events-none absolute inset-x-6 top-1/4 text-center font-semibold text-tenue md:top-1/3 md:left-[430px]">
          {fallo
            ? 'Tu navegador no pudo abrir el mapa 3D. Aun así puedes consultar las rutas.'
            : 'Levantando las montañas…'}
        </p>
      )}
      {recibirPunto && (
        <div
          role="status"
          className="papel entrar absolute inset-x-3 top-16 z-10 flex items-center justify-between gap-3 rounded-xl px-4 py-2 text-sm font-semibold md:top-3 md:right-auto md:left-1/2"
        >
          Toca el punto en el mapa
          <button type="button" className="secundario" onClick={() => setRecibirPunto(null)}>
            Cancelar
          </button>
        </div>
      )}

      <section
        aria-label="Panel"
        className="pointer-events-none absolute inset-x-0 bottom-0 flex h-[52dvh] flex-col md:inset-y-0 md:right-auto md:h-auto md:w-[400px] md:p-5"
      >
        <div className="papel pointer-events-auto flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-2xl md:flex-initial md:rounded-2xl">
          <header className="shrink-0 px-4 pt-3 md:px-5 md:pt-5">
            <h1 className="mb-3 hidden text-[1.7rem] leading-none font-extrabold tracking-tight [font-stretch:112%] md:block">
              Movilidad Tunja
            </h1>
            <nav aria-label="Secciones" className="pestanas grid grid-cols-4">
              {(Object.keys(PESTANAS) as Pestana[]).map((clave) => (
                <button
                  key={clave}
                  type="button"
                  aria-current={pestana === clave ? 'page' : undefined}
                  onClick={() => cambiarPestana(clave)}
                >
                  {PESTANAS[clave]}
                  {clave === 'avisos' && reportes.length > 0 && (
                    <span className="globo">{reportes.length}</span>
                  )}
                </button>
              ))}
            </nav>
          </header>

          <div ref={panel} className="panel min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-5">
            {!enLinea && (
              <p role="status" className="aviso mb-4">
                Sin conexión. Puedes ver las rutas y tus viajes guardados.
              </p>
            )}
            {pestana === 'viajar' && (
              <div className="flex flex-col gap-5">
                <Viajar
                  rutas={rutas}
                  extremos={extremos}
                  alCambiarExtremos={setExtremos}
                  alEscogerEnMapa={escogerEnMapa}
                  alMostrar={setViaje}
                  ahora={ahora}
                />
                <CompartirViaje viaje={compartido} />
              </div>
            )}
            {pestana === 'rutas' &&
              (activa ? (
                <article aria-label={`Ruta ${activa.codigo}`}>
                  <header className="mb-4 flex items-center gap-3">
                    <button
                      type="button"
                      aria-label="Ver todas las rutas"
                      onClick={() => elegir(null)}
                      className="-ml-1 rounded-lg p-2 active:scale-90"
                    >
                      <IconoAtras />
                    </button>
                    <Placa {...activa} />
                    <h2 className="text-lg font-bold">Ruta {activa.codigo.slice(1)}</h2>
                  </header>
                  <DetalleRuta
                    ruta={activa}
                    horario={red.horario}
                    sentido={sentido}
                    alCambiarSentido={setSentido}
                    alVerPunto={(coordenada) => {
                      setABordo(false);
                      escena?.verPunto(coordenada);
                    }}
                  />
                </article>
              ) : (
                <ListaRutas rutas={rutas} sinTrazado={red.sinTrazado} alElegir={elegir} />
              ))}
            {pestana === 'avisos' && (
              <Avisos
                usuario={sesion.usuario}
                reportes={reportes}
                rutas={rutas}
                ahora={ahora}
                alEntrar={() => setCuentaAbierta(true)}
                alEscogerEnMapa={escogerEnMapa}
                alVer={(coordenada) => escena?.verPunto(coordenada)}
              />
            )}
            {pestana === 'cupos' && (
              <Cupos
                usuario={sesion.usuario}
                novedad={novedadCupos}
                alEntrar={() => setCuentaAbierta(true)}
                alEscogerEnMapa={escogerEnMapa}
                alVer={(coordenada) => escena?.verPunto(coordenada)}
              />
            )}
          </div>

          <footer className="shrink-0 border-t border-borde px-4 py-2 text-[0.78rem] leading-snug text-tenue md:px-5 md:py-3">
            {ahora && (
              <strong className="font-bold text-tinta">
                Pasaje a esta hora: ${tarifaBus(ahora).toLocaleString('es-CO')}.{' '}
              </strong>
            )}
            Los buses del mapa son una simulación, no su ubicación real.
          </footer>
        </div>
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
        <button
          type="button"
          className={BOTON}
          aria-label={sesion.usuario ? `Cuenta de ${sesion.usuario.nombre}` : 'Entrar'}
          onClick={() => setCuentaAbierta(true)}
        >
          <IconoPersona />
        </button>
      </div>

      {cuentaAbierta && <Cuenta sesion={sesion} alCerrar={() => setCuentaAbierta(false)} />}
    </main>
  );
}
