const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

/** Celda de 7 caracteres: unos 150 m de lado. Suficiente para avisar, no para seguir a alguien. */
export const PRECISION_PUBLICA = 7;

export function geohash(lat: number, lon: number, precision = PRECISION_PUBLICA): string {
  const rangos = { lon: [-180, 180], lat: [-90, 90] } as Record<'lon' | 'lat', [number, number]>;
  let codigo = '';
  let bits = 0;
  let valor = 0;
  for (let esLon = true; codigo.length < precision; esLon = !esLon) {
    const rango = rangos[esLon ? 'lon' : 'lat'];
    const medio = (rango[0] + rango[1]) / 2;
    const arriba = (esLon ? lon : lat) >= medio;
    rango[arriba ? 0 : 1] = medio;
    valor = valor * 2 + (arriba ? 1 : 0);
    if (++bits === 5) {
      codigo += BASE32[valor];
      bits = 0;
      valor = 0;
    }
  }
  return codigo;
}

export function centroDeGeohash(codigo: string): { lat: number; lon: number } {
  const lon: [number, number] = [-180, 180];
  const lat: [number, number] = [-90, 90];
  let esLon = true;
  for (const letra of codigo) {
    const valor = BASE32.indexOf(letra);
    if (valor < 0) throw new Error('Geohash inválido');
    for (let bit = 4; bit >= 0; bit--, esLon = !esLon) {
      const rango = esLon ? lon : lat;
      rango[(valor >> bit) & 1 ? 0 : 1] = (rango[0] + rango[1]) / 2;
    }
  }
  return { lat: (lat[0] + lat[1]) / 2, lon: (lon[0] + lon[1]) / 2 };
}
