import { AttributionControl, Map as Mapa, Marker, setWorkerUrl } from 'maplibre-gl';
import { crearEstilo } from './estilo';
import type { Coordenada } from './recorrido';

setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');

/** Mapa con un solo punto que se mueve. */
export class MapaSimple {
  private readonly mapa: Mapa;
  private readonly marca: Marker;

  constructor(contenedor: HTMLElement, centro: Coordenada) {
    const tema = document.documentElement.dataset['tema'] === 'oscuro' ? 'oscuro' : 'claro';
    this.mapa = new Mapa({
      container: contenedor,
      style: crearEstilo(tema),
      center: centro,
      zoom: 15.5,
      pitch: 50,
      attributionControl: false,
    });
    this.mapa.addControl(new AttributionControl({ compact: true }), 'top-right');
    const elemento = document.createElement('div');
    elemento.className = 'marca marca-vivo';
    elemento.setAttribute('role', 'img');
    elemento.setAttribute('aria-label', 'Ubicación actual');
    this.marca = new Marker({ element: elemento }).setLngLat(centro).addTo(this.mapa);
  }

  mover(punto: Coordenada): void {
    this.marca.setLngLat(punto);
    this.mapa.easeTo({ center: punto, duration: 1200 });
  }

  destruir(): void {
    this.mapa.remove();
  }
}
