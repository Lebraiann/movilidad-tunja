import type { Lugar } from './tipos';

const MOTIVOS: Record<number, string> = {
  1: 'No diste permiso para usar tu ubicación.',
  2: 'No se pudo obtener tu ubicación.',
  3: 'Tu ubicación tardó demasiado. Intenta en un lugar abierto.',
};

export const motivoDe = ({ code }: GeolocationPositionError) => MOTIVOS[code] ?? MOTIVOS[2]!;

export const miUbicacion = () =>
  new Promise<Lugar>((listo, fallo) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        listo({ nombre: 'Mi ubicación', lat: coords.latitude, lon: coords.longitude }),
      (error) => fallo(new Error(motivoDe(error))),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    ),
  );
