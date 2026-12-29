import type { Plan } from '@movilidad/shared';
import type { Lugar } from './tipos';

/** Viajes guardados en el propio dispositivo, para consultarlos sin conexión. */
export interface ViajeGuardado {
  id: string;
  origen: Lugar;
  destino: Lugar;
  plan: Plan;
}

const ALMACEN = 'viajes';
const MAXIMO = 20;

const esperar = <T>(peticion: IDBRequest<T>) =>
  new Promise<T>((listo, fallo) => {
    peticion.onsuccess = () => listo(peticion.result);
    peticion.onerror = () => fallo(peticion.error);
  });

async function almacen(modo: IDBTransactionMode): Promise<IDBObjectStore> {
  const apertura = indexedDB.open('movilidad', 1);
  apertura.onupgradeneeded = () => apertura.result.createObjectStore(ALMACEN, { keyPath: 'id' });
  return (await esperar(apertura)).transaction(ALMACEN, modo).objectStore(ALMACEN);
}

export const claveDe = (origen: Lugar, destino: Lugar) =>
  [origen.lat, origen.lon, destino.lat, destino.lon].map((n) => n.toFixed(4)).join(',');

export async function leerGuardados(): Promise<ViajeGuardado[]> {
  return esperar<ViajeGuardado[]>((await almacen('readonly')).getAll());
}

export async function guardarViaje(viaje: Omit<ViajeGuardado, 'id'>): Promise<void> {
  const viajes = await almacen('readwrite');
  if ((await esperar(viajes.count())) >= MAXIMO)
    throw new Error(`Puedes guardar hasta ${MAXIMO} viajes`);
  await esperar(viajes.put({ ...viaje, id: claveDe(viaje.origen, viaje.destino) }));
}

export async function borrarGuardado(id: string): Promise<void> {
  await esperar((await almacen('readwrite')).delete(id));
}
