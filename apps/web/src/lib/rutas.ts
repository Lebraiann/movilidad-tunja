import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Ruta } from '@movilidad/datos/rutas';
import type { Coordenada } from './recorrido';
import type { HorarioVista, RutaVista, Sentido, SentidoVista } from './tipos';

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
  properties: { codigo: string; sentido: Sentido; distanciaKm: number; puntos: string[] };
  geometry: { coordinates: Coordenada[] };
}

const leer = async (ruta: string) => JSON.parse(await readFile(join(DATA, ruta), 'utf8'));

const horario = ({ inicio, fin, frecuenciaMin }: HorarioVista): HorarioVista => ({
  inicio,
  fin,
  frecuenciaMin,
});

/** Se ejecuta al compilar. Solo incluye rutas cuyo trazado pasó los controles. */
export async function cargarRutas(): Promise<RutaVista[]> {
  const rutas: Ruta[] = await leer('clean/rutas-buses.json');
  const lugares: Record<string, { lat: number; lon: number }> = await leer('trazados/lugares.json');
  const trazados: Trazado[] = (await leer('trazados/trazados.geojson')).features;

  const sentido = (codigo: string, cual: Sentido): SentidoVista | undefined => {
    const trazado = trazados.find(({ properties: p }) => p.codigo === codigo && p.sentido === cual);
    if (!trazado) return undefined;
    return {
      coordenadas: trazado.geometry.coordinates,
      distanciaKm: trazado.properties.distanciaKm,
      puntos: trazado.properties.puntos.map((nombre) => {
        const lugar = lugares[nombre];
        if (!lugar) throw new Error(`${codigo}: "${nombre}" no está en lugares.json`);
        return { nombre, coordenada: [lugar.lon, lugar.lat] };
      }),
    };
  };

  return rutas
    .flatMap((ruta) => {
      const ida = sentido(ruta.codigo, 'ida');
      const vuelta = sentido(ruta.codigo, 'vuelta');
      return ida && vuelta ? [{ ruta, ida, vuelta }] : [];
    })
    .map(({ ruta, ida, vuelta }, i) => ({
      codigo: ruta.codigo,
      ...PLACAS[i % PLACAS.length]!,
      tiempoADestinoMin: ruta.lunesASabado.tiempoADestinoMin,
      lunesASabado: horario(ruta.lunesASabado),
      domingosYFestivos: ruta.domingosYFestivos && horario(ruta.domingosYFestivos),
      ida,
      vuelta,
    }));
}
