import { useEffect, useSyncExternalStore } from 'react';

/** Instala el Service Worker y le entrega lo que la página ya descargó antes de que existiera. */
export function useSinConexion(mapaListo: boolean): void {
  useEffect(() => {
    if (!mapaListo || process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator))
      return;
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then(() => navigator.serviceWorker.ready)
      .then(({ active }) =>
        active?.postMessage({
          guardar: performance.getEntriesByType('resource').map(({ name }) => name),
        }),
      )
      .catch(() => undefined);
  }, [mapaListo]);
}

function observarConexion(avisar: () => void) {
  addEventListener('online', avisar);
  addEventListener('offline', avisar);
  return () => {
    removeEventListener('online', avisar);
    removeEventListener('offline', avisar);
  };
}

export const useEnLinea = () =>
  useSyncExternalStore(
    observarConexion,
    () => navigator.onLine,
    () => true,
  );
