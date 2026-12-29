// Copia a public/ lo que se sirve tal cual: el worker de MapLibre y los sitios del buscador.
import { cp, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const maplibre = dirname(fileURLToPath(import.meta.resolve('maplibre-gl')));
const web = dirname(fileURLToPath(import.meta.url));

for (const [origen, destino] of [
  [join(maplibre, 'maplibre-gl-worker.mjs'), 'maplibre/maplibre-gl-worker.mjs'],
  [join(maplibre, 'maplibre-gl-shared.mjs'), 'maplibre/maplibre-gl-shared.mjs'],
  [join(web, '../../data/ciudad/sitios.json'), 'datos/sitios.json'],
]) {
  const archivo = join(web, 'public', destino);
  await mkdir(dirname(archivo), { recursive: true });
  await cp(origen, archivo);
}
