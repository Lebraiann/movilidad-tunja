import type { Coordenada } from './recorrido';

export type Tema = 'claro' | 'oscuro';
export type Sentido = 'ida' | 'vuelta';

export interface PuntoDePaso {
  nombre: string;
  coordenada: Coordenada;
}

export interface SentidoVista {
  coordenadas: Coordenada[];
  distanciaKm: number;
  puntos: PuntoDePaso[];
}

export interface HorarioVista {
  inicio: string;
  fin: string;
  frecuenciaMin: number;
}

export interface RutaVista {
  codigo: string;
  color: string;
  colorTexto: string;
  tiempoADestinoMin: number;
  lunesASabado: HorarioVista;
  domingosYFestivos: HorarioVista | null;
  ida: SentidoVista;
  vuelta: SentidoVista;
}
