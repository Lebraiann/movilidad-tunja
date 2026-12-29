import type { Coordenada } from './recorrido';

export type Tema = 'claro' | 'oscuro';
export type Sentido = 'ida' | 'vuelta';
export type Rango = [min: number, max: number];

export interface Paso {
  nombre: string;
  /** Lugar de referencia, a diferencia de una calle. */
  esLugar: boolean;
  coordenada: Coordenada;
}

export interface SentidoVista {
  destino: string;
  coordenadas: Coordenada[];
  distanciaKm: number;
  duracionMin: number;
  pasos: Paso[];
}

export interface RutaVista {
  codigo: string;
  color: string;
  colorTexto: string;
  frecuenciaMin: Rango;
  ida: SentidoVista;
  vuelta: SentidoVista;
}

export interface RedDeRutas {
  rutas: RutaVista[];
  /** Existen en el decreto, pero su trazado no pasó los controles. */
  sinTrazado: string[];
  horario: { inicio: string; fin: string };
}

/** Lo que el mapa necesita de un viaje planeado. */
export interface ViajeEnMapa {
  tramos: { modo: 'bus' | 'caminar' | 'taxi'; linea: Coordenada[]; ruta?: string }[];
}

export interface Marca {
  coordenada: Coordenada;
  /** Clase CSS que da el color y la forma. */
  clase: string;
  texto: string;
  /** Para lectores de pantalla. */
  nombre: string;
  alTocar?: () => void;
}

/** Un lugar escogido por el usuario. */
export interface Lugar {
  nombre: string;
  lat: number;
  lon: number;
}
