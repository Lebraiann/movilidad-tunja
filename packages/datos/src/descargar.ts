import { writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { ARCHIVO_CRUDO, ARCHIVO_FUENTE } from './archivos.ts';
import { filasCrudasSchema } from './esquema.ts';

const ID = 'gcrn-dac6';
const URL_FILAS = `https://www.datos.gov.co/resource/${ID}.json?$limit=5000&$order=:id`;
const URL_METADATOS = `https://www.datos.gov.co/api/views/${ID}.json`;

const metadatosSchema = z.object({
  name: z.string(),
  attribution: z.string(),
  licenseId: z.string(),
  rowsUpdatedAt: z.number(),
});

async function obtenerJson(url: string): Promise<unknown> {
  const respuesta = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status} al consultar ${url}`);
  return respuesta.json();
}

const [filas, metadatosCrudos] = await Promise.all([
  obtenerJson(URL_FILAS),
  obtenerJson(URL_METADATOS),
]);

// Se valida antes de escribir: una respuesta inesperada no debe pisar la copia buena.
const cantidad = filasCrudasSchema.parse(filas).length;
const metadatos = metadatosSchema.parse(metadatosCrudos);

const fuente = {
  id: ID,
  nombre: metadatos.name,
  entidad: metadatos.attribution,
  licencia: metadatos.licenseId,
  url: `https://www.datos.gov.co/d/${ID}`,
  datosActualizados: new Date(metadatos.rowsUpdatedAt * 1000).toISOString(),
  descargado: new Date().toISOString(),
  filas: cantidad,
};

await writeFile(ARCHIVO_CRUDO, JSON.stringify(filas, null, 2) + '\n');
await writeFile(ARCHIVO_FUENTE, JSON.stringify(fuente, null, 2) + '\n');
console.log(`${cantidad} filas descargadas (datos de ${fuente.datosActualizados.slice(0, 10)}).`);
