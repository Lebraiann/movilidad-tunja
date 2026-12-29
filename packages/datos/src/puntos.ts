/** Variantes del dataset (sin tildes, en minúsculas) y su nombre normalizado. */
const NOMBRES: Record<string, string> = {
  altamira: 'Altamira',
  'antonia santos': 'Antonia Santos',
  arboleda: 'Arboleda',
  asis: 'Asís',
  'barrio asis': 'Asís',
  'av. norte': 'Avenida Norte',
  'avenida norte': 'Avenida Norte',
  'avenida oriental': 'Avenida Oriental',
  'avenida universitaria': 'Avenida Universitaria',
  'br. santa marta': 'Barrio Santa Marta',
  'c.c. viva': 'C.C. Viva',
  centro: 'Centro',
  'ciudad jardin': 'Ciudad Jardín',
  cooservicios: 'Cooservicios',
  escandinavo: 'Escandinavo',
  estadio: 'Estadio',
  'estancia del roble': 'Estancia del Roble',
  florida: 'Florida',
  'glorieta del gobernador': 'Glorieta del Gobernador',
  'green hills': 'Green Hills',
  'grin gills': 'Green Hills',
  'juan de castellanos': 'Juan de Castellanos',
  'la fuente': 'La Fuente',
  'barrio la fuente': 'La Fuente',
  'limite perimetro tunja': 'Límite Perímetro Tunja',
  'limite perimetro tunja (sector el lago - resolucion 2292 de 1999)':
    'Límite Perímetro Tunja (Sector El Lago)',
  muiscas: 'Muiscas',
  'barrio muiscas': 'Muiscas',
  'muisca entrada': 'Muiscas (entrada)',
  'muiscas entrada': 'Muiscas (entrada)',
  nieves: 'Nieves',
  paraiso: 'Paraíso',
  'pinos de oriente': 'Pinos de Oriente',
  pirgua: 'Pirgua',
  'prados de san luis': 'Prados de San Luis',
  'ramal florencia': 'Ramal Florencia',
  'ramal florida': 'Ramal Florida',
  'ramal sol de oriente': 'Ramal Sol de Oriente',
  'ramal sol de oriente y vuelta': 'Ramal Sol de Oriente',
  'reten sur': 'Retén Sur',
  '(retorno bts, vda. baron gallero - sector san antonio)':
    'Retorno BTS, Vereda Barón Gallero (Sector San Antonio)',
  'retorno grin gills': 'Retorno Green Hills',
  runta: 'Runta',
  'san francisco': 'San Francisco',
  'san fransisco': 'San Francisco',
  'santa ines': 'Santa Inés',
  'terminal antiguo': 'Terminal Antiguo',
  'terminal de transporte': 'Terminal de Transporte',
  triunfo: 'Triunfo',
  'triunfo (circular).': 'Triunfo',
  uniboyaca: 'Uniboyacá',
  'via moniquira': 'Vía Moniquirá',
  viaducto: 'Viaducto',
};

const clave = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Divide por guiones con espacio en algún lado, salvo dentro de paréntesis. */
export function separarPuntos(nombre: string): string[] {
  const texto = nombre.replace(/\s+/g, ' ').trim();
  return texto
    .split(/(?:\s[-–—]+\s?|[-–—]+\s)(?![^(]*\))/)
    .map((parte) => parte.trim())
    .filter(Boolean);
}

export interface PuntoDePaso {
  nombre: string;
  /** false si el texto no está en el catálogo y requiere revisión manual. */
  reconocido: boolean;
}

export function normalizarPunto(texto: string): PuntoDePaso {
  const nombre = Object.hasOwn(NOMBRES, clave(texto)) ? NOMBRES[clave(texto)] : undefined;
  return { nombre: nombre ?? texto, reconocido: nombre !== undefined };
}
