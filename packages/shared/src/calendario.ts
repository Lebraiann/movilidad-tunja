/** Colombia usa UTC-5 todo el año, sin horario de verano. */
const DESFASE_COLOMBIA_MS = 5 * 60 * 60 * 1000;
const DIA_MS = 24 * 60 * 60 * 1000;

/** Fecha cuyos campos UTC son la hora de Colombia. */
export const horaColombia = (instante: Date): Date =>
  new Date(instante.getTime() - DESFASE_COLOMBIA_MS);

/** Festivos que no se mueven: [mes, día]. */
const FIJOS = [
  [1, 1],
  [5, 1],
  [7, 20],
  [8, 7],
  [12, 8],
  [12, 25],
] as const;
/** Pasan al lunes siguiente por la Ley 51 de 1983. */
const TRASLADABLES = [
  [1, 6],
  [3, 19],
  [6, 29],
  [8, 15],
  [10, 12],
  [11, 1],
  [11, 11],
] as const;
/**
 * Días desde el domingo de Pascua: Jueves y Viernes Santo, y Ascensión, Corpus Christi
 * y Sagrado Corazón ya trasladados al lunes.
 */
const DESDE_PASCUA = [-3, -2, 43, 64, 71];

/** Domingo de Pascua, por el algoritmo gregoriano anónimo. */
function pascua(ano: number): number {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((8 * b + 13) / 25) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mesYDia = h + l - 7 * m + 114;
  return Date.UTC(ano, Math.floor(mesYDia / 31) - 1, (mesYDia % 31) + 1);
}

export function esFestivo(instante: Date): boolean {
  const local = horaColombia(instante);
  const ano = local.getUTCFullYear();
  const dia = Date.UTC(ano, local.getUTCMonth(), local.getUTCDate());
  const alLunes = ([mes, d]: readonly [number, number]) => {
    const fecha = Date.UTC(ano, mes - 1, d);
    return fecha + ((8 - new Date(fecha).getUTCDay()) % 7) * DIA_MS;
  };
  return (
    FIJOS.some(([mes, d]) => Date.UTC(ano, mes - 1, d) === dia) ||
    TRASLADABLES.some((fecha) => alLunes(fecha) === dia) ||
    DESDE_PASCUA.some((dias) => pascua(ano) + dias * DIA_MS === dia)
  );
}

export const esDomingoOFestivo = (instante: Date): boolean =>
  horaColombia(instante).getUTCDay() === 0 || esFestivo(instante);

export const minutoDelDia = (instante: Date): number => {
  const local = horaColombia(instante);
  return local.getUTCHours() * 60 + local.getUTCMinutes();
};
