import { useState } from 'react';
import type { ViajeCompartido } from '@/lib/compartir';

const HORA = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit' });

export function CompartirViaje({ viaje }: { viaje: ViajeCompartido }) {
  const { enlace, expiraEn, error, iniciar, terminar } = viaje;
  const [minutos, setMinutos] = useState(60);
  const [copiado, setCopiado] = useState(false);

  const enviar = async () => {
    if (!enlace) return;
    try {
      if (navigator.share) await navigator.share({ title: 'Sigue mi viaje', url: enlace });
      else {
        await navigator.clipboard.writeText(enlace);
        setCopiado(true);
      }
    } catch {
      // Cerró el menú de compartir: el enlace sigue disponible en pantalla.
    }
  };

  return (
    <section
      aria-label="Compartir viaje"
      className="flex flex-col gap-2 border-t border-borde pt-4 text-sm"
    >
      <h2 className="text-base font-bold">Comparte tu viaje</h2>
      {enlace && expiraEn ? (
        <>
          <p>
            Compartiendo hasta las <strong>{HORA.format(new Date(expiraEn))}</strong>. Deja esta
            página abierta: si la cierras, tu ubicación deja de actualizarse.
          </p>
          <input readOnly value={enlace} aria-label="Enlace" className="campo text-sm!" />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="principal" onClick={() => void enviar()}>
              {copiado ? 'Copiado' : 'Enviar enlace'}
            </button>
            <button
              type="button"
              className="secundario"
              onClick={() => {
                setCopiado(false);
                terminar();
              }}
            >
              Ya llegué
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="leading-snug text-tenue">
            Un familiar ve por dónde vas. El enlace lo abre una sola persona, vence solo, y ni
            nosotros podemos ver tu ubicación.
          </p>
          <div className="flex gap-2">
            <select
              aria-label="Duración"
              value={minutos}
              onChange={(evento) => setMinutos(Number(evento.target.value))}
              className="campo w-auto!"
            >
              <option value={30}>30 min</option>
              <option value={60}>1 hora</option>
              <option value={120}>2 horas</option>
            </select>
            <button
              type="button"
              className="secundario flex-1"
              onClick={() => void iniciar(minutos)}
            >
              Crear enlace
            </button>
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="aviso">
          {error}
        </p>
      )}
    </section>
  );
}
