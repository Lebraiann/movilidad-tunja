import {
  AttributionControl,
  LngLatBounds,
  Map as Mapa,
  Marker,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
  type PaddingOptions,
} from 'maplibre-gl';
import { CapaBuses, type EstadoBus } from './capa-buses';
import { crearCapas, crearCielo, crearEstilo } from './estilo';
import {
  busesEnServicio,
  crearRecorrido,
  puntoEn,
  rumboEn,
  type Coordenada,
  type Recorrido,
} from './recorrido';
import type { Marca, RutaVista, Sentido, Tema, ViajeEnMapa } from './tipos';

setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');

const CENTRO: Coordenada = [-73.3575, 5.5385];
const SENTIDOS = ['ida', 'vuelta'] as const;
const ACELERACION = 20;
const ACELERACION_A_BORDO = 4;
const DIBUJO_MS = 2200;
const CREDITOS_MS = 6000;

interface Flota {
  codigo: string;
  sentido: Sentido;
  color: string;
  recorrido: Recorrido;
  /** Metros por segundo, según el tiempo oficial de recorrido. */
  velocidad: number;
  /** Metros recorridos por cada bus. */
  avances: number[];
  presencia: number;
}

interface Opciones {
  tema: Tema;
  menosMovimiento: boolean;
  alListo: () => void;
  alElegir: (codigo: string) => void;
  alBajarse: () => void;
  alTocar: (coordenada: Coordenada) => void;
}

/** Todo lo que ocurre en el mapa. React solo le da órdenes. */
export class Escena {
  private readonly mapa: Mapa;
  private readonly capaBuses: CapaBuses;
  private readonly flotas: Flota[];
  private readonly pantallaChica = matchMedia('(max-width: 767px)');
  private activa: RutaVista | null = null;
  private sentido: Sentido = 'ida';
  private viaje: ViajeEnMapa | null = null;
  private marcas: Marker[] = [];
  private escogiendo = false;
  private enMovimiento: boolean;
  private aBordo = false;
  /** Cámara a bordo. Se lleva aparte porque el relieve altera la que reporta el mapa. */
  private seguimiento = { lon: 0, lat: 0, zoom: 0, pitch: 0, rumbo: 0 };
  private inicioDibujo: number | null = null;
  private cuadro = 0;
  private plegado = 0;
  private anterior = 0;

  constructor(
    contenedor: HTMLElement,
    private readonly rutas: RutaVista[],
    private readonly opciones: Opciones,
  ) {
    this.enMovimiento = !opciones.menosMovimiento;
    this.flotas = rutas.flatMap((ruta) =>
      SENTIDOS.map((sentido) => {
        const recorrido = crearRecorrido(ruta[sentido].coordenadas);
        const [min, max] = ruta.frecuenciaMin;
        const { duracionMin } = ruta[sentido];
        const cantidad = busesEnServicio(duracionMin, (min + max) / 2);
        return {
          codigo: ruta.codigo,
          sentido,
          color: ruta.color,
          recorrido,
          velocidad: recorrido.largo / (duracionMin * 60),
          avances: Array.from(
            { length: cantidad },
            (_, i) => ((i + 0.5) / cantidad) * recorrido.largo,
          ),
          presencia: 0,
        };
      }),
    );
    const total = this.flotas.reduce((suma, flota) => suma + flota.avances.length, 0);
    this.capaBuses = new CapaBuses(total, CENTRO, this.pantallaChica.matches ? 20 : 30);

    this.mapa = new Mapa({
      container: contenedor,
      style: crearEstilo(opciones.tema),
      center: CENTRO,
      zoom: 11.6,
      pitch: 30,
      bearing: -60,
      minZoom: 10.5,
      maxZoom: 19,
      maxPitch: 75,
      maxBounds: [-73.62, 5.32, -73.1, 5.76],
      pixelRatio: Math.min(devicePixelRatio, this.pantallaChica.matches ? 1.5 : 2),
      canvasContextAttributes: { antialias: true },
      attributionControl: false,
      locale: {
        'Map.Title': 'Mapa',
        'NavigationControl.ZoomIn': 'Acercar',
        'NavigationControl.ZoomOut': 'Alejar',
        'NavigationControl.ResetBearing': 'Arrastra para girar, toca para mirar al norte',
        'AttributionControl.ToggleAttribution': 'Mostrar u ocultar créditos',
      },
    });
    this.mapa.addControl(new AttributionControl({ compact: true }), 'bottom-right');
    this.mapa.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
    this.mapa.once('style.load', () => this.iniciar());
  }

  private iniciar(): void {
    const { mapa } = this;
    mapa.addLayer(this.capaBuses, 'nombres-vias');
    this.fuente('rutas').setData({
      type: 'FeatureCollection',
      features: this.rutas.flatMap((ruta) =>
        SENTIDOS.map((sentido) => ({
          type: 'Feature' as const,
          properties: { codigo: ruta.codigo, color: ruta.color },
          geometry: { type: 'LineString' as const, coordinates: ruta[sentido].coordenadas },
        })),
      ),
    });

    mapa.on('click', ({ lngLat }) => {
      if (this.escogiendo) this.opciones.alTocar([lngLat.lng, lngLat.lat]);
    });
    mapa.on('click', 'rutas', ({ features }) => {
      if (this.escogiendo || this.viaje) return;
      const codigo: unknown = features?.[0]?.properties['codigo'];
      if (typeof codigo === 'string') this.opciones.alElegir(codigo);
    });
    mapa.on('mouseenter', 'rutas', () => {
      if (!this.escogiendo && !this.viaje) mapa.getCanvas().style.cursor = 'pointer';
    });
    mapa.on('mouseleave', 'rutas', () => {
      if (!this.escogiendo) mapa.getCanvas().style.cursor = '';
    });
    // Mover el mapa a mano equivale a bajarse del bus.
    for (const evento of ['dragstart', 'wheel', 'touchstart'] as const) {
      mapa.on(evento, () => {
        if (!this.aBordo) return;
        // Se marca antes de avisar para que `abordar(false)` no mueva la cámara.
        this.aBordo = false;
        this.atenuarLinea();
        this.opciones.alBajarse();
      });
    }

    this.anterior = performance.now();
    this.cuadro = requestAnimationFrame(this.animar);
    this.encuadrar();
    this.plegado = window.setTimeout(() => {
      const creditos = mapa.getContainer().querySelector('.maplibregl-ctrl-attrib');
      creditos?.removeAttribute('open');
      creditos?.classList.remove('maplibregl-compact-show');
    }, CREDITOS_MS);
    this.opciones.alListo();
  }

  elegir(codigo: string | null, sentido: Sentido): void {
    const cambioRuta = (this.activa?.codigo ?? null) !== codigo;
    this.activa = this.rutas.find((ruta) => ruta.codigo === codigo) ?? null;
    this.sentido = sentido;

    const { activa } = this;
    const elegido = activa?.[sentido];
    this.fuente('activa').setData({
      type: 'FeatureCollection',
      features: elegido
        ? [
            {
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates: elegido.coordenadas },
            },
          ]
        : [],
    });
    // Las calles se leen en el panel; en el mapa solo caben los lugares y los extremos.
    const destacados = (elegido?.pasos ?? []).filter(
      ({ esLugar }, i, pasos) => esLugar || i === 0 || i === pasos.length - 1,
    );
    this.fuente('puntos').setData({
      type: 'FeatureCollection',
      features: destacados.map(({ nombre, coordenada }) => ({
        type: 'Feature',
        properties: { nombre, color: activa?.color },
        geometry: { type: 'Point', coordinates: coordenada },
      })),
    });
    this.atenuarRutas();

    this.inicioDibujo = activa ? performance.now() : null;
    if (cambioRuta) this.encuadrar();
  }

  /** Dibuja un viaje de puerta a puerta y deja solo los buses de sus rutas. */
  mostrarViaje(viaje: ViajeEnMapa | null): void {
    if (!viaje && !this.viaje) return;
    this.viaje = viaje;
    this.fuente('viaje').setData({
      type: 'FeatureCollection',
      features: (viaje?.tramos ?? []).map(({ modo, linea, ruta }) => ({
        type: 'Feature',
        properties: { modo, color: this.rutas.find((r) => r.codigo === ruta)?.color ?? '' },
        geometry: { type: 'LineString', coordinates: linea },
      })),
    });
    this.atenuarRutas();
    if (viaje) this.encuadrar();
  }

  /** Marcas HTML: se pueden tocar, enfocar con teclado y leer con lector de pantalla. */
  marcar(marcas: Marca[]): void {
    for (const marca of this.marcas) marca.remove();
    this.marcas = marcas.map(({ coordenada, clase, texto, nombre, alTocar }) => {
      const elemento = document.createElement(alTocar ? 'button' : 'div');
      elemento.className = `marca ${clase}`;
      elemento.textContent = texto;
      elemento.setAttribute('aria-label', nombre);
      if (alTocar) elemento.addEventListener('click', alTocar);
      else elemento.setAttribute('role', 'img');
      return new Marker({ element: elemento, anchor: 'bottom' })
        .setLngLat(coordenada)
        .addTo(this.mapa);
    });
  }

  escoger(escogiendo: boolean): void {
    this.escogiendo = escogiendo;
    this.mapa.getCanvas().style.cursor = escogiendo ? 'crosshair' : '';
  }

  private atenuarRutas(): void {
    const [linea, borde] = this.viaje ? [0, 0] : this.activa ? [0.22, 0.15] : [1, 0.9];
    this.mapa.setPaintProperty('rutas', 'line-opacity', linea);
    this.mapa.setPaintProperty('rutas-borde', 'line-opacity', borde);
  }

  encuadrar(): void {
    const limites = new LngLatBounds();
    const lineas = this.viaje
      ? this.viaje.tramos.map((tramo) => tramo.linea)
      : (this.activa ? [this.activa] : this.rutas).map((ruta) => ruta.ida.coordenadas);
    const puntos = lineas.flat();
    if (this.viaje || this.activa) for (const punto of puntos) limites.extend(punto);
    else {
      // Una ruta larga a una vereda no debe alejar toda la ciudad: se encuadra el 94 % central.
      const [lon, lat] = [0, 1].map((eje) => puntos.map((p) => p[eje]!).sort((a, b) => a - b));
      for (const parte of [0.03, 0.97]) {
        const i = Math.floor(puntos.length * parte);
        limites.extend([lon![i]!, lat![i]!]);
      }
    }
    // Tunja es alargada: se gira para aprovechar el lado largo de la pantalla.
    const bearing = this.pantallaChica.matches ? 14 : -28;
    const camara = this.mapa.cameraForBounds(limites, { padding: this.margen(), bearing });
    if (!camara) return;
    this.mapa.flyTo({
      ...camara,
      // La inclinación encoge lo lejano; se compensa acercando un poco.
      zoom: (camara.zoom ?? 12) + 0.35,
      pitch: 56,
      duration: this.opciones.menosMovimiento ? 0 : 3200,
      curve: 1.2,
    });
  }

  verPunto(coordenada: Coordenada): void {
    this.mapa.flyTo({
      center: coordenada,
      zoom: 16,
      pitch: 62,
      padding: this.margen(),
      duration: this.opciones.menosMovimiento ? 0 : 2400,
    });
  }

  cambiarTema(tema: Tema): void {
    for (const capa of crearCapas(tema)) {
      for (const [propiedad, valor] of Object.entries(capa.paint ?? {})) {
        this.mapa.setPaintProperty(capa.id, propiedad as never, valor as never);
      }
    }
    this.mapa.setSky(crearCielo(tema));
    this.atenuarLinea();
  }

  mover(enMovimiento: boolean): void {
    this.enMovimiento = enMovimiento;
  }

  abordar(aBordo: boolean): void {
    if (this.aBordo === aBordo) return;
    this.aBordo = aBordo;
    this.atenuarLinea();
    if (aBordo) {
      const { mapa } = this;
      mapa.stop();
      const { lng: lon, lat } = mapa.getCenter();
      this.seguimiento = {
        lon,
        lat,
        zoom: mapa.getZoom(),
        pitch: mapa.getPitch(),
        rumbo: mapa.getBearing(),
      };
      // Se sube al bus más cercano al comienzo, para ver casi todo el recorrido.
      this.flotaActiva()?.avances.sort((a, b) => a - b);
    } else {
      this.encuadrar();
    }
  }

  /** A bordo la línea taparía la calle; se deja como guía. */
  private atenuarLinea(): void {
    this.mapa.setPaintProperty('activa', 'line-opacity', this.aBordo ? 0.5 : 1);
    this.mapa.setPaintProperty('activa-brillo', 'line-opacity', this.aBordo ? 0.15 : 0.45);
  }

  destruir(): void {
    cancelAnimationFrame(this.cuadro);
    clearTimeout(this.plegado);
    this.mapa.remove();
  }

  private seVe(codigo: string): boolean {
    if (this.viaje) return this.viaje.tramos.some((tramo) => tramo.ruta === codigo);
    return !this.activa || this.activa.codigo === codigo;
  }

  private fuente(id: string): GeoJSONSource {
    return this.mapa.getSource(id) as GeoJSONSource;
  }

  private flotaActiva(): Flota | undefined {
    return this.flotas.find(
      (flota) => flota.codigo === this.activa?.codigo && flota.sentido === this.sentido,
    );
  }

  private margen(): PaddingOptions {
    return this.pantallaChica.matches
      ? {
          top: 80,
          bottom: Math.round(innerHeight * 0.52),
          left: 24,
          right: 24,
        }
      : { top: 80, bottom: 60, left: 430, right: 70 };
  }

  private readonly animar = (ahora: number): void => {
    this.cuadro = requestAnimationFrame(this.animar);
    // Al volver de otra pestaña no se debe saltar todo el tiempo transcurrido.
    const segundos = Math.min((ahora - this.anterior) / 1000, 0.1);
    this.anterior = ahora;

    if (this.moverBuses(segundos)) this.mapa.triggerRepaint();
    this.dibujarRuta(ahora);
    if (this.aBordo) this.seguirBus(segundos);
  };

  private moverBuses(segundos: number): boolean {
    let cambio = this.enMovimiento;
    const aceleracion = this.aBordo ? ACELERACION_A_BORDO : ACELERACION;
    const buses: EstadoBus[] = [];

    for (const flota of this.flotas) {
      const { recorrido, avances } = flota;
      const meta = this.seVe(flota.codigo) ? 1 : 0;
      if (Math.abs(meta - flota.presencia) > 0.005) {
        flota.presencia += (meta - flota.presencia) * Math.min(1, segundos * 6);
        cambio = true;
      }
      if (this.enMovimiento) {
        const paso = flota.velocidad * aceleracion * segundos;
        flota.avances = avances.map((metros) => (metros + paso) % recorrido.largo);
      }
      for (const metros of flota.avances) {
        // Aparecen y desaparecen con suavidad en los extremos.
        const extremo = Math.min(1, metros / 180, (recorrido.largo - metros) / 180);
        buses.push({
          coordenada: puntoEn(recorrido, metros),
          rumbo: rumboEn(recorrido, metros),
          color: flota.color,
          presencia: flota.presencia * extremo,
        });
      }
    }
    this.capaBuses.buses = buses;
    return cambio;
  }

  /** La línea avanza desde el origen hasta el destino. */
  private dibujarRuta(ahora: number): void {
    if (this.inicioDibujo === null || !this.activa) return;
    const { color } = this.activa;
    const t = this.opciones.menosMovimiento
      ? 1
      : Math.min(1, (ahora - this.inicioDibujo) / DIBUJO_MS);
    const avance = Math.max(0.001, 1 - (1 - t) ** 3);
    const degradado =
      t === 1
        ? ['interpolate', ['linear'], ['line-progress'], 0, color, 1, color]
        : ['step', ['line-progress'], color, avance, 'rgba(0,0,0,0)'];
    this.mapa.setPaintProperty('activa', 'line-gradient', degradado as never);
    this.mapa.setPaintProperty('activa-brillo', 'line-gradient', degradado as never);
    if (t === 1) this.inicioDibujo = null;
  }

  private seguirBus(segundos: number): void {
    const flota = this.flotaActiva();
    const metros = flota?.avances[0];
    if (!flota || metros === undefined) return;

    const camara = this.seguimiento;
    const acercar = (desde: number, hasta: number, rapidez: number) =>
      desde + (hasta - desde) * Math.min(1, segundos * rapidez);

    const [lon, lat] = puntoEn(flota.recorrido, metros);
    const rumbo = (rumboEn(flota.recorrido, metros, 45) * 180) / Math.PI;
    const giro = ((((rumbo - camara.rumbo) % 360) + 540) % 360) - 180;
    this.seguimiento = {
      lon: acercar(camara.lon, lon, 5),
      lat: acercar(camara.lat, lat, 5),
      zoom: acercar(camara.zoom, 18, 1.6),
      pitch: acercar(camara.pitch, 66, 1.6),
      rumbo: camara.rumbo + giro * Math.min(1, segundos * 1.8),
    };
    this.mapa.jumpTo({
      center: [this.seguimiento.lon, this.seguimiento.lat],
      zoom: this.seguimiento.zoom,
      pitch: this.seguimiento.pitch,
      bearing: this.seguimiento.rumbo,
      // El bus queda bajo el centro, para ver lo que viene adelante.
      padding: { ...this.margen(), top: Math.round(innerHeight * 0.3) },
    });
  }
}
