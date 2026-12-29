// MapLibre carga su worker como archivo aparte; se sirve desde el propio dominio.
import { cp, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const origen = dirname(fileURLToPath(import.meta.resolve('maplibre-gl')));
const destino = join(dirname(fileURLToPath(import.meta.url)), 'public', 'maplibre');

await mkdir(destino, { recursive: true });
for (const archivo of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) {
  await cp(join(origen, archivo), join(destino, archivo));
}
