import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { decretoSchema } from '@movilidad/datos/decreto';
import type { Coordenada } from './recorrido';
import type { Paso, RedDeRutas, Sentido, SentidoVista } from './tipos';

const DATA = join(process.cwd(), '..', '..', 'data');

const PLACAS = [
  { color: '#d9432c', colorTexto: '#ffffff' },
  { color: '#2467c9', colorTexto: '#ffffff' },
  { color: '#f2ab1d', colorTexto: '#2a1c00' },
  { color: '#0f8a6b', colorTexto: '#ffffff' },
  { color: '#8a4fc4', colorTexto: '#ffffff' },
  { color: '#e57aa3', colorTexto: '#35091b' },
];

interface Trazado {
  properties: {
    codigo: string;
    sentido: Sentido;
    aceptada: boolean;
    distanciaKm: number;
    pasos: Paso[];
  };
  geometry: { coordinates: Coordenada[] };
}

const leer = async (ruta: string) => JSON.parse(await readFile(join(DATA, ruta), 'utf8'));

/** "Despacho Sector El Lago (Municipio de Cómbita)" se lee mejor como "Sector El Lago". */
const sinAclaraciones = (nombre: string) =>
  nombre.replace(/^Despacho /, '').replace(/ \(.*\)$/, '');

/** Se ejecuta al compilar. Solo incluye rutas cuyo trazado pasó los controles. */
export async function cargarRutas(): Promise<RedDeRutas> {
  const { rutas, horario } = decretoSchema.parse(await leer('decreto/rutas.json'));
  const trazados: Trazado[] = (await leer('trazados/trazados.geojson')).features;
  const aceptado = (codigo: string, sentido: Sentido) =>
    trazados.find(
      ({ properties: p }) => p.codigo === codigo && p.sentido === sentido && p.aceptada,
    );

  const red: RedDeRutas = { rutas: [], sinTrazado: [], horario };
  rutas.forEach((ruta, i) => {
    const ida = aceptado(ruta.codigo, 'ida');
    const vuelta = aceptado(ruta.codigo, 'vuelta');
    if (!ida || !vuelta) {
      red.sinTrazado.push(ruta.codigo);
      return;
    }
    // El decreto da el tiempo de ida y vuelta: se reparte según la distancia de cada sentido.
    const [min, max] = ruta.recorridoMin;
    const minPorKm = (min + max) / 2 / (ida.properties.distanciaKm + vuelta.properties.distanciaKm);
    const sentido = ({ properties, geometry }: Trazado, destino: string): SentidoVista => ({
      destino: sinAclaraciones(destino),
      coordenadas: geometry.coordinates,
      distanciaKm: properties.distanciaKm,
      duracionMin: Math.round(properties.distanciaKm * minPorKm),
      pasos: properties.pasos.map(({ nombre, esLugar, coordenada }) => ({
        nombre: nombre.replace(/^Despacho /, ''),
        esLugar,
        coordenada,
      })),
    });
    red.rutas.push({
      codigo: ruta.codigo,
      ...PLACAS[i % PLACAS.length]!,
      frecuenciaMin: ruta.frecuenciaMin,
      ida: sentido(ida, ruta.ida.at(-1)!),
      vuelta: sentido(vuelta, ruta.vuelta.at(-1)!),
    });
  });
  return red;
}
