import { useSyncExternalStore } from 'react';
import type { Tema } from './tipos';

function observarTema(avisar: () => void) {
  const observador = new MutationObserver(avisar);
  observador.observe(document.documentElement, { attributeFilter: ['data-tema'] });
  return () => observador.disconnect();
}

/** El tema vive en <html data-tema>, donde lo deja el script inicial. */
export function useTema(): Tema {
  return useSyncExternalStore(
    observarTema,
    () => (document.documentElement.dataset['tema'] === 'oscuro' ? 'oscuro' : 'claro'),
    () => 'claro',
  );
}

export function guardarTema(tema: Tema): void {
  document.documentElement.dataset['tema'] = tema;
  try {
    localStorage.setItem('tema', tema);
  } catch {
    // Sin almacenamiento disponible, el tema dura lo que dure la visita.
  }
}

function cadaMinuto(avisar: () => void) {
  const id = setInterval(avisar, 10_000);
  return () => clearInterval(id);
}

/** Minuto actual desde época, o null mientras se renderiza en el servidor. */
export function useMinuto(): number | null {
  return useSyncExternalStore(
    cadaMinuto,
    () => Math.floor(Date.now() / 60_000),
    () => null,
  );
}
