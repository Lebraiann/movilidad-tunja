import { useEffect, useRef } from 'react';

/** Llave pública de Cloudflare Turnstile. Vacía en la demostración local. */
export const LLAVE_ANTIBOT = process.env['NEXT_PUBLIC_TURNSTILE_LLAVE'];

interface Turnstile {
  render: (contenedor: HTMLElement, opciones: { sitekey: string }) => string;
  remove: (id: string) => void;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

/** Agrega al formulario el campo oculto `cf-turnstile-response`. */
export function Antibot() {
  const contenedor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!LLAVE_ANTIBOT) return;
    const sitekey = LLAVE_ANTIBOT;
    let id: string | undefined;
    const mostrar = () => {
      if (contenedor.current) id = window.turnstile?.render(contenedor.current, { sitekey });
    };
    const guion = document.createElement('script');
    guion.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    guion.addEventListener('load', mostrar);
    if (window.turnstile) mostrar();
    else document.head.append(guion);
    return () => {
      guion.removeEventListener('load', mostrar);
      if (id) window.turnstile?.remove(id);
    };
  }, []);

  return LLAVE_ANTIBOT ? <div ref={contenedor} /> : null;
}
