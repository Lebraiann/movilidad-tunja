import { readFile, writeFile } from 'node:fs/promises';
import { ARCHIVO_LIMPIO, ARCHIVO_PUNTOS, ARCHIVO_TRAZADOS } from './archivos.ts';
import type { Ruta } from './limpiar.ts';
import { desviacionPct, puntosSchema, respuestaOsrmSchema, urlOsrm } from './trazado.ts';

const SERVIDOR = process.env['OSRM_URL'] ?? 'https://router.project-osrm.org';
const MAX_DESVIACION_PCT = 10;
const MAX_DISTANCIA_A_VIA_M = 50;

const recorridos = puntosSchema.parse(JSON.parse(await readFile(ARCHIVO_PUNTOS, 'utf8')));
const rutas: Ruta[] = JSON.parse(await readFile(ARCHIVO_LIMPIO, 'utf8'));

const features = [];
const totalKm = new Map<string, number>();

// En serie, para no cargar el servidor público de demostración.
for (const { codigo, sentido, puntos } of recorridos) {
  const respuesta = await fetch(urlOsrm(SERVIDOR, puntos), { signal: AbortSignal.timeout(30_000) });
  if (!respuesta.ok) throw new Error(`${codigo} ${sentido}: OSRM respondió ${respuesta.status}`);
  const { routes, waypoints } = respuestaOsrmSchema.parse(await respuesta.json());

  const lejano = waypoints.findIndex((w) => w.distance > MAX_DISTANCIA_A_VIA_M);
  if (lejano !== -1) {
    throw new Error(`${codigo} ${sentido}: "${puntos[lejano]?.nombre}" está lejos de una vía`);
  }

  const { distance, geometry } = routes[0]!;
  totalKm.set(codigo, (totalKm.get(codigo) ?? 0) + distance / 1000);
  features.push({
    type: 'Feature',
    properties: {
      codigo,
      sentido,
      estado: 'estimado',
      distanciaKm: Math.round(distance / 10) / 100,
      supuestos: puntos.filter((p) => p.origen === 'supuesto').map((p) => p.nombre),
    },
    geometry,
  });
}

for (const [codigo, km] of totalKm) {
  const oficial = rutas.find((ruta) => ruta.codigo === codigo)?.distanciaKm;
  if (oficial === undefined) throw new Error(`${codigo}: no existe en rutas-buses.json`);
  const desviacion = desviacionPct(km, oficial);
  console.log(`${codigo}: ${km.toFixed(2)} km trazados, ${oficial} oficiales (${desviacion} %)`);
  if (Math.abs(desviacion) > MAX_DESVIACION_PCT) {
    throw new Error(`${codigo}: la desviación supera ${MAX_DESVIACION_PCT} %`);
  }
}

await writeFile(
  ARCHIVO_TRAZADOS,
  JSON.stringify({ type: 'FeatureCollection', features }, null, 2) + '\n',
);
