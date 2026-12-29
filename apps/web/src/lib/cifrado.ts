/** Cifrado de extremo a extremo para compartir la ubicación. La llave nunca llega al servidor. */

export interface Posicion {
  lat: number;
  lon: number;
  /** Radio de error del GPS, en metros. */
  precision: number;
  /** Milisegundos desde época. */
  hora: number;
}

const VECTOR_BYTES = 12;

const aTexto = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
const aBytes = (texto: string) =>
  Uint8Array.from(atob(texto.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

export const crearLlave = () => aTexto(crypto.getRandomValues(new Uint8Array(32)));

const importar = (llave: string) =>
  crypto.subtle.importKey('raw', aBytes(llave), 'AES-GCM', false, ['encrypt', 'decrypt']);

export async function cifrar(posicion: Posicion, llave: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(VECTOR_BYTES));
  const texto = new TextEncoder().encode(JSON.stringify(posicion));
  const cifrado = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await importar(llave),
    texto,
  );
  return aTexto(new Uint8Array([...iv, ...new Uint8Array(cifrado)]));
}

export async function descifrar(cifrado: string, llave: string): Promise<Posicion> {
  const bytes = aBytes(cifrado);
  const texto = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(0, VECTOR_BYTES) },
    await importar(llave),
    bytes.slice(VECTOR_BYTES),
  );
  return JSON.parse(new TextDecoder().decode(texto));
}
