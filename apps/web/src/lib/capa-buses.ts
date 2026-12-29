import { MercatorCoordinate, type CustomLayerInterface, type Map as Mapa } from 'maplibre-gl';
import {
  AmbientLight,
  BoxGeometry,
  Camera,
  Color,
  DirectionalLight,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Coordenada } from './recorrido';

export interface EstadoBus {
  coordenada: Coordenada;
  /** Radianes desde el norte, en sentido horario. */
  rumbo: number;
  color: string;
  /** 0 oculto, 1 tamaño completo. */
  presencia: number;
}

const LARGO_M = 11;
const ARRIBA = new Vector3(0, 0, 1);

function caja(
  tamano: [number, number, number],
  centro: [number, number, number],
  color: string,
): BufferGeometry {
  const geometria = new BoxGeometry(...tamano).translate(...centro);
  const { r, g, b } = new Color(color);
  const vertices = geometria.getAttribute('position').count;
  const colores = Array.from({ length: vertices }, () => [r, g, b]).flat();
  return geometria.setAttribute('color', new Float32BufferAttribute(colores, 3));
}

/** Vidrios, franja, techo, luces y ruedas. El bus mira al norte (+y), con el piso en z = 0. */
function detallesDelBus(): BufferGeometry {
  const vidrio = '#25393f';
  return mergeGeometries([
    caja([4.06, 7.4, 1.15], [0, -0.5, 2.75], vidrio),
    caja([3.4, 0.12, 1.5], [0, 5.48, 2.6], vidrio),
    caja([3.1, 0.12, 0.9], [0, -5.48, 2.8], vidrio),
    caja([4.05, 10.4, 0.28], [0, 0, 1.55], '#ffffff'),
    caja([1.9, 2.6, 0.45], [0, -1.8, 4.1], '#ffffff'),
    caja([0.6, 0.14, 0.35], [-1.35, 5.49, 1.1], '#ffe9a8'),
    caja([0.6, 0.14, 0.35], [1.35, 5.49, 1.1], '#ffe9a8'),
    caja([4.1, 1.7, 1.1], [0, 3.3, 0.55], '#1a1a1a'),
    caja([4.1, 1.7, 1.1], [0, -3.3, 0.55], '#1a1a1a'),
  ]);
}

/** Dibuja todos los buses en tres llamadas, dentro del contexto WebGL del mapa. */
export class CapaBuses implements CustomLayerInterface {
  readonly id = 'buses';
  readonly type = 'custom';
  readonly renderingMode = '3d';

  buses: EstadoBus[] = [];

  private mapa: Mapa | undefined;
  private renderer: WebGLRenderer | undefined;
  private readonly escena = new Scene();
  private readonly camara = new Camera();
  private readonly carroceria: InstancedMesh;
  private readonly mallas: InstancedMesh[];
  private readonly origen: MercatorCoordinate;
  /** Unidades Mercator por metro a la latitud de la ciudad. */
  private readonly unidad: number;
  private readonly color = new Color();
  private readonly posicion = new Vector3();
  private readonly giro = new Quaternion();
  private readonly escala = new Vector3();
  private readonly matriz = new Matrix4();

  constructor(
    maximo: number,
    private readonly centro: Coordenada,
    /** Largo mínimo de un bus en pantalla, en píxeles. */
    private readonly largoMinimoPx: number,
  ) {
    this.origen = MercatorCoordinate.fromLngLat(centro);
    this.unidad = this.origen.meterInMercatorCoordinateUnits();

    const sombra = new InstancedMesh(
      new PlaneGeometry(5.4, 12.4).translate(0.5, -0.4, 0.25),
      new MeshBasicMaterial({ color: '#04110e', transparent: true, opacity: 0.28 }),
      maximo,
    );
    this.carroceria = new InstancedMesh(
      new RoundedBoxGeometry(4, LARGO_M, 3.4, 3, 0.55).translate(0, 0, 2.3),
      new MeshLambertMaterial(),
      maximo,
    );
    const detalles = new InstancedMesh(
      detallesDelBus(),
      new MeshLambertMaterial({ vertexColors: true }),
      maximo,
    );
    this.mallas = [sombra, this.carroceria, detalles];
    for (const malla of this.mallas) {
      malla.frustumCulled = false;
      malla.count = 0;
      malla.instanceMatrix.setUsage(DynamicDrawUsage);
      this.escena.add(malla);
    }

    const sol = new DirectionalLight('#fff4dc', 2.6);
    sol.position.set(-40, -70, 100);
    this.escena.add(sol, new AmbientLight('#dcebf0', 1.7));
  }

  onAdd(mapa: Mapa, gl: WebGLRenderingContext | WebGL2RenderingContext): void {
    this.mapa = mapa;
    this.renderer = new WebGLRenderer({
      canvas: mapa.getCanvas(),
      context: gl as WebGL2RenderingContext,
      antialias: true,
    });
    this.renderer.autoClear = false;
  }

  onRemove(): void {
    for (const malla of this.mallas) {
      malla.geometry.dispose();
      for (const material of [malla.material].flat()) material.dispose();
      malla.dispose();
    }
    this.renderer?.dispose();
  }

  render(...[, entrada]: Parameters<CustomLayerInterface['render']>): void {
    const { mapa, renderer, origen, unidad } = this;
    if (!mapa || !renderer) return;

    const visibles = this.colocar(mapa);
    if (visibles === 0) return;

    this.camara.projectionMatrix
      .fromArray(Array.from(entrada.defaultProjectionData.mainMatrix))
      .multiply(this.matriz.makeTranslation(origen.x, origen.y, 0))
      .scale(this.escala.set(unidad, -unidad, unidad));
    this.camara.projectionMatrixInverse.copy(this.camara.projectionMatrix).invert();

    renderer.resetState();
    renderer.render(this.escena, this.camara);
    renderer.resetState();
  }

  private colocar(mapa: Mapa): number {
    // De lejos el bus se agranda para seguir viéndose; de cerca queda algo mayor que el real.
    const latitud = (this.centro[1] * Math.PI) / 180;
    const metrosPorPixel = (78_271.5 * Math.cos(latitud)) / 2 ** mapa.getZoom();
    const tamano = Math.max(1.5, (this.largoMinimoPx * metrosPorPixel) / LARGO_M);
    // Se corre a la derecha para que ida y vuelta no se atraviesen.
    const carril = 2.6 * tamano;

    let n = 0;
    for (const { coordenada, rumbo, color, presencia } of this.buses) {
      if (presencia < 0.02) continue;
      const m = MercatorCoordinate.fromLngLat(coordenada);
      this.posicion.set(
        (m.x - this.origen.x) / this.unidad + Math.cos(rumbo) * carril,
        (this.origen.y - m.y) / this.unidad - Math.sin(rumbo) * carril,
        mapa.queryTerrainElevation(coordenada) ?? 0,
      );
      this.giro.setFromAxisAngle(ARRIBA, -rumbo);
      this.matriz.compose(this.posicion, this.giro, this.escala.setScalar(tamano * presencia));
      for (const malla of this.mallas) malla.setMatrixAt(n, this.matriz);
      this.carroceria.setColorAt(n, this.color.set(color));
      n++;
    }
    for (const malla of this.mallas) {
      malla.count = n;
      malla.instanceMatrix.needsUpdate = true;
    }
    if (this.carroceria.instanceColor) this.carroceria.instanceColor.needsUpdate = true;
    return n;
  }
}
