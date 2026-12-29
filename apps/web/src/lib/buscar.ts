import { normalizar } from '@movilidad/shared';
import type { Lugar } from './tipos';

export type SitioCrudo = [
  nombre: string,
  tipo: 'barrio' | 'lugar' | 'cruce',
  lon: number,
  lat: number,
];
export interface Sitio extends Lugar {
  tipo: SitioCrudo[1];
  buscable: string;
}

const ABREVIATURAS: [RegExp, string][] = [
  [/\b(cra|kra|kr|cr|carr|krr)\b\.?/g, 'carrera'],
  [/\b(cl|cll|clle)\b\.?/g, 'calle'],
  [/\b(dg|diag)\b\.?/g, 'diagonal'],
  [/\b(tv|tr|trans|transv)\b\.?/g, 'transversal'],
  [/\b(av|avda)\b\.?/g, 'avenida'],
];
const VIA = '(calle|carrera|diagonal|transversal|avenida)';

/** "Cra 10 # 19-35" pasa a "carrera 10 calle 19". */
export function interpretar(texto: string): string {
  let limpio = normalizar(texto);
  for (const [abreviatura, completa] of ABREVIATURAS)
    limpio = limpio.replace(abreviatura, completa);
  return limpio
    .replace(/(\d+)\s*([a-z])\b/g, '$1$2')
    .replace(
      new RegExp(`${VIA} (\\d+\\w*)\\s*(?:#|no\\.?|n°)\\s*(\\d+\\w*)(?:\\s*-\\s*\\d+)?`),
      (_, via: string, numero: string, otra: string) =>
        `${via} ${numero} ${via === 'carrera' || via === 'transversal' ? 'calle' : 'carrera'} ${otra}`,
    )
    .replace(/[#,]|\b(con|esquina|y)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const prepararSitios = (crudos: SitioCrudo[]): Sitio[] =>
  crudos.map(([nombre, tipo, lon, lat]) => ({
    nombre,
    tipo,
    lon,
    lat,
    buscable: ` ${normalizar(nombre).replace(/[^\p{L}\d]+/gu, ' ')} `,
  }));

const ORDEN = { barrio: 0, lugar: 1, cruce: 2 };

export function buscarSitios(sitios: Sitio[], texto: string, maximo = 7): Sitio[] {
  const consulta = interpretar(texto);
  if (consulta.length < 2) return [];
  // "calle 19" debe ir junto: si no, también saldría "Calle 10 con Carrera 19".
  const direcciones = consulta.match(new RegExp(`${VIA} \\d+\\w*`, 'g')) ?? [];
  const palabras = direcciones
    .reduce((resto, direccion) => resto.replace(direccion, ''), consulta)
    .split(' ')
    .filter(Boolean);
  const puntaje = ({ buscable, tipo }: Sitio) =>
    (buscable.startsWith(` ${consulta}`) ? 0 : 10) +
    // Lo recién escrito puede estar incompleto: "calle 1" antes que "calle 19".
    (buscable.includes(` ${consulta} `) ? 0 : 5) +
    ORDEN[tipo] +
    buscable.length / 100;
  return sitios
    .filter(
      ({ buscable }) =>
        direcciones.every((d) => buscable.includes(` ${d} `)) &&
        palabras.every((p) => buscable.includes(` ${p}`)),
    )
    .sort((a, b) => puntaje(a) - puntaje(b))
    .slice(0, maximo);
}

let descarga: Promise<Sitio[]> | undefined;

/** Se busca en el navegador: lo que se escribe no sale del dispositivo y sirve sin conexión. */
export function cargarSitios(): Promise<Sitio[]> {
  descarga ??= fetch('/datos/sitios.json')
    .then((respuesta) => respuesta.json())
    .then(prepararSitios)
    .catch((error) => {
      descarga = undefined;
      throw error;
    });
  return descarga;
}
