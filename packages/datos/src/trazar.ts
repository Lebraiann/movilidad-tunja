import { readFile, writeFile } from 'node:fs/promises';
import {
  ARCHIVO_DECRETO,
  ARCHIVO_LUGARES,
  ARCHIVO_NOMBRES,
  ARCHIVO_RED,
  ARCHIVO_REVISION,
  ARCHIVO_TRAZADOS,
} from './archivos.ts';
import { decretoSchema, lugaresSchema, nombresSchema } from './decreto.ts';
import { elegirOpcion } from './elegir.ts';
import { construirRed, redSchema } from './red-vial.ts';
import { seguirCalles } from './seguir-calles.ts';

const DESVIOS_M = [400, 700, 1000, 1500, 2000, 3000, 5000];

const leer = async (archivo: URL) => JSON.parse(await readFile(archivo, 'utf8'));
const { rutas } = decretoSchema.parse(await leer(ARCHIVO_DECRETO));
const lugares = lugaresSchema.parse(await leer(ARCHIVO_LUGARES));
const nombres = nombresSchema.parse(await leer(ARCHIVO_NOMBRES));
const red = construirRed(redSchema.parse(await leer(ARCHIVO_RED)));

const features = [];
const revision = [];
for (const ruta of rutas) {
  const opciones = DESVIOS_M.map((desvio) => {
    const ida = seguirCalles(red, ruta.ida, lugares, nombres, desvio);
    const vuelta = seguirCalles(red, ruta.vuelta, lugares, nombres, desvio);
    return {
      ida,
      vuelta,
      desviacionPct: Math.round(((ida.km + vuelta.km) / ruta.longitudKm - 1) * 1000) / 10,
      cobertura: Math.min(ida.cobertura, vuelta.cobertura),
    };
  });
  const { opcion, aceptada } = elegirOpcion(opciones);
  revision.push({
    codigo: ruta.codigo,
    aceptada,
    desviacionPct: opcion.desviacionPct,
    coberturaPct: Math.round(opcion.cobertura * 100),
    ida: { omitidos: opcion.ida.omitidos, sinUbicar: opcion.ida.sinUbicar },
    vuelta: { omitidos: opcion.vuelta.omitidos, sinUbicar: opcion.vuelta.sinUbicar },
  });
  console.log(
    `${ruta.codigo}: ${aceptada ? 'aceptada' : 'pendiente'}, ${opcion.desviacionPct} % de distancia, ${Math.round(opcion.cobertura * 100)} % de calles`,
  );
  for (const sentido of ['ida', 'vuelta'] as const) {
    const { coordenadas, km, recorridos } = opcion[sentido];
    features.push({
      type: 'Feature',
      properties: {
        codigo: ruta.codigo,
        sentido,
        aceptada,
        distanciaKm: Math.round(km * 100) / 100,
        pasos: recorridos,
      },
      geometry: { type: 'LineString', coordinates: coordenadas },
    });
  }
}

await writeFile(ARCHIVO_TRAZADOS, JSON.stringify({ type: 'FeatureCollection', features }) + '\n');
await writeFile(ARCHIVO_REVISION, JSON.stringify(revision, null, 2) + '\n');
console.log(`${revision.filter((r) => r.aceptada).length} de ${rutas.length} rutas aceptadas.`);
