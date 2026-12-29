import { readFile, writeFile } from 'node:fs/promises';
import { ARCHIVO_AVISOS, ARCHIVO_CRUDO, ARCHIVO_LIMPIO } from './archivos.ts';
import { filasCrudasSchema } from './esquema.ts';
import { limpiarRutas } from './limpiar.ts';

const filas = filasCrudasSchema.parse(JSON.parse(await readFile(ARCHIVO_CRUDO, 'utf8')));
const { rutas, avisos } = limpiarRutas(filas);

await writeFile(ARCHIVO_LIMPIO, JSON.stringify(rutas, null, 2) + '\n');
await writeFile(ARCHIVO_AVISOS, JSON.stringify(avisos, null, 2) + '\n');

console.log(`${filas.length} filas convertidas en ${rutas.length} rutas, ${avisos.length} avisos.`);
for (const { ruta, tipo, detalle } of avisos) console.log(`- ${ruta} [${tipo}] ${detalle}`);
