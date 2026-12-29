import type { CSSProperties } from 'react';

interface Props {
  codigo: string;
  color: string;
  colorTexto: string;
}

/** La tabla que los buses llevan en el parabrisas. */
export const Placa = ({ codigo, color, colorTexto }: Props) => (
  <span
    className="placa grid h-10 w-16 shrink-0 place-items-center rounded-lg text-xl leading-none"
    style={{ '--placa': color, '--placa-texto': colorTexto } as CSSProperties}
  >
    {codigo}
  </span>
);
