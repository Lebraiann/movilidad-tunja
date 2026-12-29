const DATA = new URL('../../../data/', import.meta.url);

export const ARCHIVO_CRUDO = new URL('raw/gcrn-dac6.json', DATA);
export const ARCHIVO_FUENTE = new URL('raw/gcrn-dac6.fuente.json', DATA);
export const ARCHIVO_LIMPIO = new URL('clean/rutas-buses.json', DATA);
export const ARCHIVO_AVISOS = new URL('clean/avisos.json', DATA);
