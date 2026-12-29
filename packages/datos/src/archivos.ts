const DATA = new URL('../../../data/', import.meta.url);

export const ARCHIVO_DECRETO = new URL('decreto/rutas.json', DATA);

// Se descargan con `npm run descargar`; pesan varios megas y no se versionan.
export const ARCHIVO_RED = new URL('osm/red-vial.json', DATA);
export const ARCHIVO_SITIOS_CRUDO = new URL('osm/sitios.json', DATA);
export const ARCHIVO_LIMITE_CRUDO = new URL('osm/limite.json', DATA);
export const ARCHIVO_BARRIOS_CRUDO = new URL('osm/barrios.json', DATA);

export const ARCHIVO_NOMBRES = new URL('trazados/nombres.json', DATA);
export const ARCHIVO_LUGARES = new URL('trazados/lugares.json', DATA);
export const ARCHIVO_TRAZADOS = new URL('trazados/trazados.geojson', DATA);
export const ARCHIVO_REVISION = new URL('trazados/revision.json', DATA);

export const ARCHIVO_LIMITE = new URL('ciudad/limite.geojson', DATA);
export const ARCHIVO_SITIOS = new URL('ciudad/sitios.json', DATA);
export const ARCHIVO_CALLES = new URL('ciudad/calles.json', DATA);
