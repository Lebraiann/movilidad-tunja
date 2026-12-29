// Descarga de OpenStreetMap y Datos Abiertos lo que usan `trazar` y `ciudad`.
import { mkdir, writeFile } from 'node:fs/promises';
import {
  ARCHIVO_BARRIOS_CRUDO,
  ARCHIVO_LIMITE_CRUDO,
  ARCHIVO_RED,
  ARCHIVO_SITIOS_CRUDO,
} from './archivos.ts';

const SERVIDOR = process.env['OVERPASS_URL'] ?? 'https://overpass-api.de/api/interpreter';
const BARRIOS = 'https://www.datos.gov.co/resource/4ryc-k7fx.json?$limit=1000';
const ZONA = '5.43,-73.46,5.64,-73.27';
const VIAS =
  'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|track|road';

const CONSULTAS = [
  {
    archivo: ARCHIVO_RED,
    consulta: `way["highway"~"^(${VIAS})(_link)?$"](${ZONA});out body geom;`,
  },
  {
    archivo: ARCHIVO_SITIOS_CRUDO,
    consulta: `nwr["name"][~"^(amenity|shop|tourism|leisure|place|healthcare|historic|office)$"~"."](${ZONA});out center tags;`,
  },
  {
    archivo: ARCHIVO_LIMITE_CRUDO,
    consulta: `relation["boundary"="administrative"]["admin_level"="6"]["name"="Tunja"](${ZONA});out geom;`,
  },
];

async function bajar(url: string, opciones?: RequestInit): Promise<string> {
  const respuesta = await fetch(url, {
    ...opciones,
    // Overpass rechaza peticiones sin estos encabezados.
    headers: { Accept: 'application/json', 'User-Agent': 'open-data-script/1.0' },
    signal: AbortSignal.timeout(180_000),
  });
  if (!respuesta.ok) throw new Error(`${url} respondió ${respuesta.status}`);
  return JSON.stringify(await respuesta.json());
}

await mkdir(new URL('.', ARCHIVO_RED), { recursive: true });
for (const { archivo, consulta } of CONSULTAS) {
  const body = new URLSearchParams({ data: `[out:json][timeout:120];${consulta}` });
  await writeFile(archivo, await bajar(SERVIDOR, { method: 'POST', body }));
}
await writeFile(ARCHIVO_BARRIOS_CRUDO, await bajar(BARRIOS));
console.log('Descarga completa.');
