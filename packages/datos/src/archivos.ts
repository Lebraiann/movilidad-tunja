const DATA = new URL('../../../data/', import.meta.url);

export const ARCHIVO_CRUDO = new URL('raw/gcrn-dac6.json', DATA);
export const ARCHIVO_FUENTE = new URL('raw/gcrn-dac6.fuente.json', DATA);
export const ARCHIVO_LIMPIO = new URL('clean/rutas-buses.json', DATA);
export const ARCHIVO_AVISOS = new URL('clean/avisos.json', DATA);
export const ARCHIVO_TRAZADOS = new URL('trazados/trazados.geojson', DATA);
export const ARCHIVO_LUGARES = new URL('trazados/lugares.json', DATA);
export const ARCHIVO_AJUSTES = new URL('trazados/ajustes.json', DATA);
export const ARCHIVO_PENDIENTES = new URL('trazados/pendientes.json', DATA);
export const ARCHIVO_BORRADORES = new URL('trazados/borradores.geojson', DATA);
