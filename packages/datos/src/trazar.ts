import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as esperar } from 'node:timers/promises';
import {
  ARCHIVO_AJUSTES,
  ARCHIVO_BORRADORES,
  ARCHIVO_LIMPIO,
  ARCHIVO_LUGARES,
  ARCHIVO_PENDIENTES,
  ARCHIVO_TRAZADOS,
} from './archivos.ts';
import type { Ruta } from './limpiar.ts';
import {
  ajustesSchema,
  desviacionPct,
  lugaresSchema,
  motivosDeRevision,
  respuestaOsrmSchema,
  urlOsrm,
  type Lugar,
} from './trazado.ts';

const SERVIDOR = process.env['OSRM_URL'] ?? 'https://router.project-osrm.org';
const PAUSA_MS = 1000;
const INTENTOS = 5;

const leer = async (archivo: URL) => JSON.parse(await readFile(archivo, 'utf8'));
const rutas: Ruta[] = await leer(ARCHIVO_LIMPIO);
const lugares = lugaresSchema.parse(await leer(ARCHIVO_LUGARES));
const ajustes = ajustesSchema.parse(await leer(ARCHIVO_AJUSTES));

/** Va en serie y con pausas, para no cargar el servidor público de demostración. */
async function consultarOsrm(puntos: Lugar[]) {
  for (let intento = 1; ; intento++) {
    await esperar(PAUSA_MS * intento);
    try {
      const respuesta = await fetch(urlOsrm(SERVIDOR, puntos), {
        signal: AbortSignal.timeout(20_000),
      });
      if (!respuesta.ok) throw new Error(`OSRM respondió ${respuesta.status}`);
      return respuestaOsrmSchema.parse(await respuesta.json());
    } catch (error) {
      if (intento === INTENTOS) throw error;
    }
  }
}

async function trazar(codigo: string, sentido: 'ida' | 'vuelta', nombres: string[]) {
  const { routes, waypoints } = await consultarOsrm(nombres.map((nombre) => lugares[nombre]!));
  const { distance, geometry, legs } = routes[0]!;
  const circunvalarKm =
    legs
      .flatMap((leg) => leg.steps)
      .filter((step) => step.name.startsWith('Avenida Circunvalar'))
      .reduce((suma, step) => suma + step.distance, 0) / 1000;

  return {
    km: distance / 1000,
    circunvalarKm,
    lejosDeVia: nombres.filter((_, i) => waypoints[i]!.distance > 80),
    feature: {
      type: 'Feature',
      properties: {
        codigo,
        sentido,
        distanciaKm: Math.round(distance / 10) / 100,
        puntos: nombres,
      },
      geometry,
    },
  };
}

const trazados = [];
const borradores = [];
const pendientes = [];

for (const ruta of rutas) {
  const { codigo } = ruta;
  const { ida, vuelta } = ajustes[codigo] ?? { ida: ruta.ida.puntos, vuelta: ruta.vuelta.puntos };

  const sinUbicar = [...new Set([...ida, ...vuelta])].filter((n) => !Object.hasOwn(lugares, n));
  if (sinUbicar.length > 0) {
    pendientes.push({ codigo, motivos: sinUbicar.map((nombre) => `sin ubicar: ${nombre}`) });
    console.log(`${codigo}: pendiente, sin ubicar ${sinUbicar.join(', ')}`);
    continue;
  }

  const sentidos = [await trazar(codigo, 'ida', ida), await trazar(codigo, 'vuelta', vuelta)];
  const features = sentidos.map((s) => s.feature);
  const desviacion = desviacionPct(
    sentidos.reduce((suma, s) => suma + s.km, 0),
    ruta.distanciaKm,
  );
  const motivos = motivosDeRevision({
    desviacion,
    circunvalarKm: Math.max(...sentidos.map((s) => s.circunvalarKm)),
    lejosDeVia: [...new Set(sentidos.flatMap((s) => s.lejosDeVia))],
  });

  if (motivos.length === 0) {
    trazados.push(...features);
  } else {
    borradores.push(...features);
    pendientes.push({ codigo, motivos });
  }
  console.log(`${codigo}: ${desviacion} % ${motivos.length ? motivos.join('; ') : 'estimado'}`);
}

const coleccion = (features: unknown[]) =>
  JSON.stringify({ type: 'FeatureCollection', features }) + '\n';

await writeFile(ARCHIVO_TRAZADOS, coleccion(trazados));
await writeFile(ARCHIVO_BORRADORES, coleccion(borradores));
await writeFile(ARCHIVO_PENDIENTES, JSON.stringify(pendientes, null, 2) + '\n');
console.log(`${trazados.length / 2} rutas estimadas, ${pendientes.length} pendientes.`);
