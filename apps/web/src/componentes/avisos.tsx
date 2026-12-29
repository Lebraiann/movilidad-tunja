import { useState } from 'react';
import { TIPOS_REPORTE, type Reporte, type TipoReporte, type Usuario } from '@movilidad/shared';
import { mensajeDe, pedir } from '@/lib/api';
import type { Coordenada } from '@/lib/recorrido';
import { TIPOS } from '@/lib/reportes';
import type { Lugar, RutaVista } from '@/lib/tipos';
import { miUbicacion } from '@/lib/ubicacion';

interface Props {
  usuario: Usuario | null;
  reportes: Reporte[];
  rutas: RutaVista[];
  ahora: Date | null;
  alEntrar: () => void;
  alEscogerEnMapa: (recibir: (lugar: Lugar) => void) => void;
  alVer: (coordenada: Coordenada) => void;
}

export function Avisos(props: Props) {
  const { usuario, reportes, rutas, ahora, alEntrar, alEscogerEnMapa, alVer } = props;
  const [tipo, setTipo] = useState<TipoReporte>('bus-pasando');
  const [ruta, setRuta] = useState('');
  const [mensaje, setMensaje] = useState<string | null>(null);

  const intentar = async (tarea: () => Promise<unknown>, exito: string) => {
    setMensaje(null);
    try {
      await tarea();
      setMensaje(exito);
    } catch (error) {
      setMensaje(error instanceof Error && !('estado' in error) ? error.message : mensajeDe(error));
    }
  };
  const reportar = ({ lat, lon }: Lugar) =>
    pedir('/reportes', {
      metodo: 'POST',
      cuerpo: { tipo, punto: { lat, lon }, ...(ruta && { ruta }) },
    });
  const gracias = 'Gracias. Tu aviso dura 20 minutos, y más si otros lo confirman.';

  return (
    <div className="flex flex-col gap-4">
      {usuario ? (
        <section aria-label="Avisar algo" className="flex flex-col gap-3">
          <div role="group" aria-label="Qué pasa" className="grid grid-cols-2 gap-2">
            {TIPOS_REPORTE.map((opcion) => (
              <button
                key={opcion}
                type="button"
                aria-pressed={opcion === tipo}
                onClick={() => setTipo(opcion)}
                className="rounded-lg border-2 border-borde px-3 py-2 text-left text-sm font-semibold aria-pressed:border-tinta"
              >
                {TIPOS[opcion].nombre}
              </button>
            ))}
          </div>
          {tipo !== 'trancon' && (
            <label className="flex items-center justify-between gap-3 text-sm">
              Ruta
              <select
                value={ruta}
                onChange={(evento) => setRuta(evento.target.value)}
                className="campo w-auto!"
              >
                <option value="">No sé</option>
                {rutas.map(({ codigo }) => (
                  <option key={codigo}>{codigo}</option>
                ))}
              </select>
            </label>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className="principal"
              onClick={() => void intentar(async () => reportar(await miUbicacion()), gracias)}
            >
              Avisar aquí
            </button>
            <button
              type="button"
              className="secundario"
              onClick={() =>
                alEscogerEnMapa((lugar) => void intentar(() => reportar(lugar), gracias))
              }
            >
              Tocar el mapa
            </button>
          </div>
          <p className="text-[0.8rem] leading-snug text-tenue">
            Se publica una zona de unos 150 metros, sin tu nombre ni el punto exacto.
          </p>
        </section>
      ) : (
        <section className="flex flex-col gap-2">
          <p className="text-sm">Entra para avisar trancones, desvíos o si un bus ya pasó.</p>
          <button type="button" className="principal" onClick={alEntrar}>
            Entrar
          </button>
        </section>
      )}

      {mensaje && (
        <p role="status" className="aviso">
          {mensaje}
        </p>
      )}

      <section aria-label="Avisos vigentes">
        <h2 className="mb-2 font-bold">Ahora en Tunja</h2>
        {reportes.length === 0 && <p className="text-sm text-tenue">No hay avisos vigentes.</p>}
        <ul className="flex flex-col gap-2">
          {reportes.map((reporte) => {
            const hace = ahora
              ? Math.max(0, Math.round((ahora.getTime() - Date.parse(reporte.creadoEn)) / 60_000))
              : 0;
            const votar = (vale: boolean) =>
              void intentar(
                () => pedir(`/reportes/${reporte.id}/voto`, { metodo: 'POST', cuerpo: { vale } }),
                'Gracias por ayudar a que los avisos sean confiables.',
              );
            return (
              <li key={reporte.id} className="entrar rounded-xl border-2 border-borde p-3">
                <button
                  type="button"
                  className="flex w-full items-baseline justify-between gap-2 text-left"
                  onClick={() => alVer([reporte.punto.lon, reporte.punto.lat])}
                >
                  <span className="font-bold">
                    {TIPOS[reporte.tipo].nombre}
                    {reporte.ruta && ` · ${reporte.ruta}`}
                  </span>
                  <span className="text-xs text-tenue">
                    {hace === 0 ? 'ahora' : `hace ${hace} min`}
                  </span>
                </button>
                {usuario && (
                  <div className="mt-2 flex gap-2 text-sm">
                    <button type="button" className="secundario" onClick={() => votar(true)}>
                      Sigue ahí ({reporte.aFavor})
                    </button>
                    <button type="button" className="secundario" onClick={() => votar(false)}>
                      Ya no ({reporte.enContra})
                    </button>
                    {usuario.rol === 'moderador' || usuario.rol === 'admin' ? (
                      <button
                        type="button"
                        className="secundario"
                        onClick={() =>
                          void intentar(
                            () => pedir(`/reportes/${reporte.id}`, { metodo: 'DELETE' }),
                            'Aviso retirado.',
                          )
                        }
                      >
                        Retirar
                      </button>
                    ) : null}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
