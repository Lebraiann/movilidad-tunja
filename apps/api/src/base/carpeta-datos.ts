import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Carpeta `data/` del repositorio. La API se ejecuta desde `apps/api`. */
export const DATA = pathToFileURL(resolve(process.env['CARPETA_DATOS'] ?? '../../data') + '/');
