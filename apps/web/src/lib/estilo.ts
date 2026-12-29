import type { LayerSpecification, SkySpecification, StyleSpecification } from 'maplibre-gl';
import type { Tema } from './tipos';

/** Claro: mañana de páramo. Oscuro: noche fría con luces cálidas en las avenidas. */
const PALETAS = {
  claro: {
    suelo: '#e4ebe2',
    verde: '#c6d8c0',
    agua: '#9cc4cc',
    viaMenor: '#f6f8f3',
    viaMayor: '#ffffff',
    viaBorde: '#c9d3c8',
    tren: '#a9b5aa',
    edificioBajo: '#dcdcd0',
    edificioAlto: '#c9b8a4',
    sombra: '#4d6f66',
    luz: '#fffdf2',
    texto: '#24423a',
    halo: '#f3f6f0',
    bordeRuta: '#ffffff',
    cielo: '#8fb9cf',
    horizonte: '#e9efe6',
  },
  oscuro: {
    suelo: '#12211f',
    verde: '#183029',
    agua: '#0d3440',
    viaMenor: '#223734',
    viaMayor: '#4a4a35',
    viaBorde: '#0d1918',
    tren: '#2f4642',
    edificioBajo: '#22393a',
    edificioAlto: '#41585a',
    sombra: '#050c0c',
    luz: '#2e4d48',
    texto: '#c3d6cc',
    halo: '#0f1c1a',
    bordeRuta: '#0b1514',
    cielo: '#060d14',
    horizonte: '#1b3338',
  },
};

const FUENTE = ['Noto Sans Bold'];
const REDONDA = { 'line-cap': 'round', 'line-join': 'round' };

const clase = (...clases: string[]) => ['in', ['get', 'class'], ['literal', clases]];

const ancho = (z11: number, z14: number, z18: number) => [
  'interpolate',
  ['exponential', 1.5],
  ['zoom'],
  11,
  z11,
  14,
  z14,
  18,
  z18,
];

export function crearCapas(tema: Tema): LayerSpecification[] {
  const c = PALETAS[tema];
  const altura = ['coalesce', ['get', 'render_height'], 5];
  const mayores = clase('motorway', 'trunk', 'primary', 'secondary');
  const mapa = (capa: string) => ({ source: 'mapa', 'source-layer': capa });

  const capas = [
    { id: 'fondo', type: 'background', paint: { 'background-color': c.suelo } },
    {
      id: 'verde',
      type: 'fill',
      ...mapa('landcover'),
      filter: clase('wood', 'grass'),
      paint: { 'fill-color': c.verde, 'fill-opacity': 0.6 },
    },
    { id: 'parques', type: 'fill', ...mapa('park'), paint: { 'fill-color': c.verde } },
    {
      id: 'relieve',
      type: 'hillshade',
      source: 'relieve',
      paint: {
        'hillshade-shadow-color': c.sombra,
        'hillshade-highlight-color': c.luz,
        'hillshade-accent-color': c.sombra,
        'hillshade-exaggeration': 0.45,
      },
    },
    { id: 'agua', type: 'fill', ...mapa('water'), paint: { 'fill-color': c.agua } },
    {
      id: 'rios',
      type: 'line',
      ...mapa('waterway'),
      paint: { 'line-color': c.agua, 'line-width': 1.4 },
    },
    {
      id: 'tren',
      type: 'line',
      ...mapa('transportation'),
      filter: clase('rail'),
      paint: { 'line-color': c.tren, 'line-width': 1.2, 'line-dasharray': [4, 2] },
    },
    {
      id: 'vias-menores',
      type: 'line',
      ...mapa('transportation'),
      minzoom: 12,
      filter: clase('tertiary', 'minor', 'service'),
      layout: REDONDA,
      paint: { 'line-color': c.viaMenor, 'line-width': ancho(0.4, 1.8, 16) },
    },
    {
      id: 'vias-mayores-borde',
      type: 'line',
      ...mapa('transportation'),
      filter: mayores,
      layout: REDONDA,
      paint: { 'line-color': c.viaBorde, 'line-width': ancho(2, 5.5, 27) },
    },
    {
      id: 'vias-mayores',
      type: 'line',
      ...mapa('transportation'),
      filter: mayores,
      layout: REDONDA,
      paint: { 'line-color': c.viaMayor, 'line-width': ancho(1.2, 4, 24) },
    },
    {
      id: 'rutas-borde',
      type: 'line',
      source: 'rutas',
      layout: REDONDA,
      paint: { 'line-color': c.bordeRuta, 'line-width': ancho(5, 8, 16) },
    },
    {
      id: 'rutas',
      type: 'line',
      source: 'rutas',
      layout: REDONDA,
      paint: { 'line-color': ['get', 'color'], 'line-width': ancho(3, 5, 11) },
    },
    {
      id: 'activa-brillo',
      type: 'line',
      source: 'activa',
      layout: REDONDA,
      paint: { 'line-width': ancho(18, 26, 48), 'line-blur': 16, 'line-opacity': 0.45 },
    },
    {
      id: 'activa',
      type: 'line',
      source: 'activa',
      layout: REDONDA,
      paint: { 'line-width': ancho(5, 8, 15) },
    },
    {
      id: 'viaje-borde',
      type: 'line',
      source: 'viaje',
      filter: ['==', ['get', 'modo'], 'bus'],
      layout: REDONDA,
      paint: { 'line-color': c.bordeRuta, 'line-width': ancho(8, 12, 21) },
    },
    {
      id: 'viaje-bus',
      type: 'line',
      source: 'viaje',
      filter: ['==', ['get', 'modo'], 'bus'],
      layout: REDONDA,
      paint: { 'line-color': ['get', 'color'], 'line-width': ancho(5, 8, 15) },
    },
    {
      id: 'viaje-pie',
      type: 'line',
      source: 'viaje',
      filter: ['!=', ['get', 'modo'], 'bus'],
      layout: REDONDA,
      paint: {
        'line-color': c.texto,
        'line-width': ancho(3, 5, 9),
        'line-dasharray': [0.1, 1.8],
      },
    },
    {
      id: 'edificios',
      type: 'fill-extrusion',
      ...mapa('building'),
      minzoom: 13,
      paint: {
        'fill-extrusion-color': [
          'interpolate',
          ['linear'],
          altura,
          4,
          c.edificioBajo,
          35,
          c.edificioAlto,
        ],
        // Los edificios crecen al acercarse, en lugar de aparecer de golpe.
        'fill-extrusion-height': [
          'interpolate',
          ['linear'],
          ['zoom'],
          13,
          0,
          14.2,
          ['*', 1.3, altura],
        ],
        'fill-extrusion-opacity': 0.92,
      },
    },
    {
      id: 'nombres-vias',
      type: 'symbol',
      ...mapa('transportation_name'),
      minzoom: 14,
      layout: {
        'symbol-placement': 'line',
        'text-field': ['get', 'name'],
        'text-font': FUENTE,
        'text-size': 11,
      },
      paint: { 'text-color': c.texto, 'text-halo-color': c.halo, 'text-halo-width': 1.4 },
    },
    {
      id: 'barrios',
      type: 'symbol',
      ...mapa('place'),
      minzoom: 12.5,
      filter: clase('suburb', 'neighbourhood', 'quarter'),
      layout: {
        'text-field': ['get', 'name'],
        'text-font': FUENTE,
        'text-size': 11,
        'text-max-width': 7,
      },
      paint: {
        'text-color': c.texto,
        'text-opacity': 0.7,
        'text-halo-color': c.halo,
        'text-halo-width': 1.2,
      },
    },
    {
      id: 'puntos',
      type: 'circle',
      source: 'puntos',
      paint: {
        'circle-radius': 6,
        'circle-color': c.halo,
        'circle-stroke-color': ['get', 'color'],
        'circle-stroke-width': 3.5,
      },
    },
    {
      id: 'puntos-nombre',
      type: 'symbol',
      source: 'puntos',
      layout: {
        'text-field': ['get', 'nombre'],
        'text-font': FUENTE,
        'text-size': 14,
        'text-variable-anchor': ['bottom', 'top', 'left', 'right'],
        'text-radial-offset': 0.9,
        'text-justify': 'auto',
      },
      paint: { 'text-color': c.texto, 'text-halo-color': c.halo, 'text-halo-width': 2.2 },
    },
  ];
  // Las expresiones se infieren como arreglos sueltos; MapLibre las valida al cargar.
  return capas as unknown as LayerSpecification[];
}

export function crearCielo(tema: Tema): SkySpecification {
  const c = PALETAS[tema];
  return {
    'sky-color': c.cielo,
    'horizon-color': c.horizonte,
    'fog-color': c.suelo,
    'sky-horizon-blend': 0.7,
    'horizon-fog-blend': 0.7,
    'fog-ground-blend': 0.75,
  };
}

const VACIO = { type: 'FeatureCollection' as const, features: [] };

const ELEVACION = {
  type: 'raster-dem' as const,
  tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
  encoding: 'terrarium' as const,
  tileSize: 256,
  maxzoom: 13,
};

export function crearEstilo(tema: Tema): StyleSpecification {
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      mapa: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      terreno: {
        ...ELEVACION,
        attribution:
          '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles</a>',
      },
      relieve: ELEVACION,
      rutas: { type: 'geojson', data: VACIO },
      activa: { type: 'geojson', data: VACIO, lineMetrics: true },
      puntos: { type: 'geojson', data: VACIO },
      viaje: { type: 'geojson', data: VACIO },
    },
    terrain: { source: 'terreno', exaggeration: 1.5 },
    sky: crearCielo(tema),
    light: { anchor: 'map', position: [1.3, 210, 40], intensity: 0.35 },
    layers: crearCapas(tema),
  };
}
