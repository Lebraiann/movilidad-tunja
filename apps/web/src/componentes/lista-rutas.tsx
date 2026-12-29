import { useState } from 'react';
import { normalizar } from '@movilidad/shared';
import type { RutaVista } from '@/lib/tipos';
import { Placa } from './placa';

interface Props {
  rutas: RutaVista[];
  sinTrazado: string[];
  alElegir: (codigo: string) => void;
}

const enLista = new Intl.ListFormat('es-CO');

export function ListaRutas({ rutas, sinTrazado, alElegir }: Props) {
  const [filtro, setFiltro] = useState('');
  const buscado = normalizar(filtro);
  const visibles = rutas.filter(
    ({ codigo, ida, vuelta }) =>
      codigo.toLowerCase() === buscado ||
      [...ida.pasos, ...vuelta.pasos].some(({ nombre }) => normalizar(nombre).includes(buscado)),
  );

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <input
        type="search"
        value={filtro}
        onChange={(evento) => setFiltro(evento.target.value)}
        placeholder="Barrio, calle o código"
        aria-label="Filtrar rutas"
        className="campo"
      />
      <ul className="flex flex-col gap-2">
        {visibles.map((ruta, i) => (
          <li key={ruta.codigo}>
            <button
              type="button"
              onClick={() => alElegir(ruta.codigo)}
              style={{ animationDelay: `${Math.min(i, 10) * 45}ms` }}
              className="fila entrar flex w-full items-center gap-3 rounded-xl p-1.5 text-left"
            >
              <Placa {...ruta} />
              <span className="min-w-0 flex-1 text-sm leading-tight font-semibold">
                <span className="block truncate">{ruta.vuelta.destino}</span>
                <span className="block truncate">{ruta.ida.destino}</span>
              </span>
              <span className="text-xs text-tenue tabular-nums">
                {ruta.frecuenciaMin.join('–')} min
              </span>
            </button>
          </li>
        ))}
      </ul>
      {visibles.length === 0 && <p className="text-sm">Ninguna ruta pasa por “{filtro}”.</p>}
      <p className="text-[0.8rem] leading-snug text-tenue">
        {enLista.format(sinTrazado)} también operan, pero su recorrido aún no se puede dibujar con
        confianza.
      </p>
    </div>
  );
}
