// Prepara lo que la API y el buscador necesitan de la ciudad: límite, sitios y calles.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import {
  ARCHIVO_BARRIOS_CRUDO,
  ARCHIVO_CALLES,
  ARCHIVO_LIMITE,
  ARCHIVO_LIMITE_CRUDO,
  ARCHIVO_RED,
  ARCHIVO_SITIOS,
  ARCHIVO_SITIOS_CRUDO,
} from './archivos.ts';
import { crucesDe, grafoDe, unirAnillo, type Sitio } from './mapa-ciudad.ts';
import { redSchema } from './red-vial.ts';

const leer = async (archivo: URL) => JSON.parse(await readFile(archivo, 'utf8'));
const red = redSchema.parse(await leer(ARCHIVO_RED)).elements;

interface SitioOsm {
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags: Record<string, string>;
}
interface Barrio {
  barrio: string;
  latitud: string;
  longitud: string;
  esvereda: boolean;
}

/** Lo que nadie busca para llegar en bus, o que no es un punto de la ciudad. */
const EXCLUIDOS =
  /^(town|city|village|state|parking|parking_space|waste_transfer_station|animal_breeding|boundary_stone|bicycle_parking|recycling|public_bookcase|path)$/;
const CATEGORIAS = [
  'amenity',
  'shop',
  'tourism',
  'leisure',
  'place',
  'healthcare',
  'historic',
  'office',
];

const capitalizar = (texto: string) =>
  texto
    .toLowerCase()
    .replace(/(^|[\s(.])\p{L}/gu, (letra) => letra.toUpperCase())
    .replace(/ (De|Del|La|Las|El|Los|Y) /g, (nexo) => nexo.toLowerCase());

const redondear = (grados: number) => Math.round(grados * 1e5) / 1e5;

const lugares: Sitio[] = (await leer(ARCHIVO_SITIOS_CRUDO)).elements.flatMap((s: SitioOsm) => {
  const lat = s.lat ?? s.center?.lat;
  const lon = s.lon ?? s.center?.lon;
  const nombre = s.tags['name'];
  if (!lat || !lon || !nombre || CATEGORIAS.some((c) => EXCLUIDOS.test(s.tags[c] ?? ''))) return [];
  return [[nombre, 'lugar', redondear(lon), redondear(lat)]];
});
const barrios: Sitio[] = (await leer(ARCHIVO_BARRIOS_CRUDO)).flatMap((b: Barrio) => {
  const [lat, lon] = [Number(b.latitud), Number(b.longitud)];
  if (!(lat > 5.4 && lat < 5.65 && lon > -73.5 && lon < -73.25)) return [];
  const nombre = `${b.esvereda ? 'Vereda' : 'Barrio'} ${capitalizar(b.barrio)}`;
  return [[nombre, 'barrio', redondear(lon), redondear(lat)]];
});

// OSM repite un sitio como punto y como edificio: basta uno por nombre y manzana.
const vistos = new Set<string>();
const sitios = [...barrios, ...lugares, ...crucesDe(red)].filter(([nombre, , lon, lat]) => {
  const clave = `${nombre.toLowerCase()} ${lon.toFixed(3)} ${lat.toFixed(3)}`;
  return !vistos.has(clave) && vistos.add(clave);
});

const [limite] = (await leer(ARCHIVO_LIMITE_CRUDO)).elements;
const anillo = unirAnillo(
  limite.members
    .filter((m: { role: string }) => m.role === 'outer')
    .map((m: { geometry: { lat: number; lon: number }[] }) =>
      m.geometry.map((g) => [redondear(g.lon), redondear(g.lat)]),
    ),
);
const grafo = grafoDe(red);

await mkdir(new URL('.', ARCHIVO_LIMITE), { recursive: true });
await writeFile(
  ARCHIVO_LIMITE,
  JSON.stringify({
    type: 'Feature',
    properties: { nombre: 'Tunja' },
    geometry: { type: 'Polygon', coordinates: [anillo] },
  }) + '\n',
);
await writeFile(ARCHIVO_SITIOS, JSON.stringify(sitios) + '\n');
await writeFile(ARCHIVO_CALLES, JSON.stringify(grafo) + '\n');
console.log(
  `${sitios.length} sitios, ${grafo.vias.length} vías, límite de ${anillo.length} puntos.`,
);
