import { useDeferredValue, useEffect, useId, useState } from 'react';
import { buscarSitios, cargarSitios, type Sitio } from '@/lib/buscar';
import type { Lugar } from '@/lib/tipos';
import { miUbicacion } from '@/lib/ubicacion';
import { IconoMira, IconoPunto } from './iconos';

interface Props {
  etiqueta: string;
  valor: Lugar | null;
  alCambiar: (lugar: Lugar | null) => void;
  /** Pide un toque en el mapa y devuelve el punto. */
  alEscogerEnMapa: (recibir: (lugar: Lugar) => void) => void;
}

const TIPOS = { barrio: 'Barrio', lugar: 'Lugar', cruce: 'Esquina' };

export function BuscadorPunto({ etiqueta, valor, alCambiar, alEscogerEnMapa }: Props) {
  const id = useId();
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [resaltado, setResaltado] = useState(0);
  const [sitios, setSitios] = useState<Sitio[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const consulta = useDeferredValue(texto);
  const sugerencias = abierto ? buscarSitios(sitios, consulta) : [];

  useEffect(() => {
    if (abierto && sitios.length === 0)
      cargarSitios()
        .then(setSitios)
        .catch(() => setAviso('No se pudo cargar la lista de lugares.'));
  }, [abierto, sitios.length]);

  const elegir = (lugar: Lugar) => {
    alCambiar({ nombre: lugar.nombre, lat: lugar.lat, lon: lugar.lon });
    setAbierto(false);
    setAviso(null);
  };

  return (
    <div
      className="relative"
      onBlur={(evento) => {
        if (!evento.currentTarget.contains(evento.relatedTarget)) setAbierto(false);
      }}
    >
      <label htmlFor={id} className="sr-only">
        {etiqueta}
      </label>
      <input
        id={id}
        role="combobox"
        aria-expanded={sugerencias.length > 0}
        aria-controls={`${id}-lista`}
        aria-autocomplete="list"
        aria-activedescendant={sugerencias.length > 0 ? `${id}-${resaltado}` : undefined}
        autoComplete="off"
        placeholder={etiqueta}
        className="campo pr-20"
        value={abierto ? texto : (valor?.nombre ?? texto)}
        onFocus={(evento) => {
          setTexto(valor?.nombre ?? texto);
          setAbierto(true);
          evento.target.select();
        }}
        onChange={(evento) => {
          setTexto(evento.target.value);
          setAbierto(true);
          setResaltado(0);
          if (valor) alCambiar(null);
        }}
        onKeyDown={(evento) => {
          const paso = { ArrowDown: 1, ArrowUp: -1 }[evento.key];
          const elegida = sugerencias[resaltado];
          if (paso && sugerencias.length > 0) {
            evento.preventDefault();
            setResaltado((resaltado + paso + sugerencias.length) % sugerencias.length);
          } else if (evento.key === 'Enter' && elegida) {
            evento.preventDefault();
            elegir(elegida);
          } else if (evento.key === 'Escape') setAbierto(false);
        }}
      />
      <div className="absolute top-0 right-1 flex h-11 items-center text-tenue">
        <button
          type="button"
          aria-label={`${etiqueta}: usar mi ubicación`}
          className="rounded-lg p-2 hover:text-tinta"
          onClick={() =>
            miUbicacion()
              .then(elegir)
              .catch((error: Error) => setAviso(error.message))
          }
        >
          <IconoMira />
        </button>
        <button
          type="button"
          aria-label={`${etiqueta}: escoger en el mapa`}
          className="rounded-lg p-2 hover:text-tinta"
          onClick={() => {
            setAbierto(false);
            alEscogerEnMapa(elegir);
          }}
        >
          <IconoPunto />
        </button>
      </div>
      {sugerencias.length > 0 && (
        <ul
          id={`${id}-lista`}
          role="listbox"
          aria-label={etiqueta}
          className="papel absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-xl p-1"
        >
          {sugerencias.map((sitio, i) => (
            <li
              key={`${sitio.nombre}${sitio.lat}${sitio.lon}`}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === resaltado}
              // Antes que el blur, que cierra la lista.
              onPointerDown={(evento) => evento.preventDefault()}
              onClick={() => elegir(sitio)}
              onPointerEnter={() => setResaltado(i)}
              className="sugerencia flex cursor-pointer items-baseline justify-between gap-3 rounded-lg px-3 py-2 text-sm font-semibold"
            >
              <span>{sitio.nombre}</span>
              <span className="text-xs font-normal text-tenue">{TIPOS[sitio.tipo]}</span>
            </li>
          ))}
        </ul>
      )}
      {aviso && (
        <p role="alert" className="mt-1 text-sm font-semibold">
          {aviso}
        </p>
      )}
    </div>
  );
}
