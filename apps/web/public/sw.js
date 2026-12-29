// Consulta sin conexión: la aplicación, sus rutas y el mapa que ya se haya visto.
const APLICACION = 'aplicacion-v1';
const MAPA = 'mapa-v1';
const MAXIMO = { [APLICACION]: 150, [MAPA]: 800 };
const ORIGENES_MAPA = ['https://tiles.openfreemap.org', 'https://s3.amazonaws.com'];

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(APLICACION).then((cache) => cache.addAll(['/', '/datos/sitios.json'])),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      for (const nombre of await caches.keys())
        if (nombre !== APLICACION && nombre !== MAPA) await caches.delete(nombre);
      await self.clients.claim();
    })(),
  );
});

// En la primera visita la página carga antes que este archivo: avisa lo que ya descargó.
self.addEventListener('message', ({ data, source }) => {
  if (!source || !Array.isArray(data?.guardar)) return;
  for (const url of data.guardar) {
    const nombre = cacheDe(new URL(url, self.location.origin));
    if (nombre) desdeCache(nombre, new Request(url)).catch(() => undefined);
  }
});

function cacheDe({ origin, pathname }) {
  if (ORIGENES_MAPA.includes(origin)) return MAPA;
  if (
    origin === self.location.origin &&
    /^\/(_next\/static|maplibre|datos|iconos)\//.test(pathname)
  )
    return APLICACION;
  return null;
}

async function guardar(nombre, peticion, respuesta) {
  if (!respuesta.ok) return;
  const cache = await caches.open(nombre);
  await cache.put(peticion, respuesta);
  const claves = await cache.keys();
  // La portada nunca se descarta: es lo que abre la aplicación sin conexión.
  const sobrantes = claves.filter((c) => new URL(c.url).pathname !== '/');
  for (const clave of sobrantes.slice(0, Math.max(0, claves.length - MAXIMO[nombre])))
    await cache.delete(clave);
}

async function desdeCache(nombre, peticion) {
  const guardada = await caches.match(peticion);
  if (guardada) return guardada;
  const respuesta = await fetch(peticion);
  await guardar(nombre, peticion, respuesta.clone());
  return respuesta;
}

async function desdeRed(peticion) {
  try {
    const respuesta = await fetch(peticion);
    if (new URL(peticion.url).pathname === '/') await guardar(APLICACION, '/', respuesta.clone());
    return respuesta;
  } catch (error) {
    const guardada = await caches.match('/');
    if (guardada) return guardada;
    throw error;
  }
}

self.addEventListener('fetch', (evento) => {
  const { request } = evento;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // La API nunca se guarda: trae datos personales o que cambian a cada momento.
  if (request.mode === 'navigate' && !url.pathname.startsWith('/api/'))
    return evento.respondWith(desdeRed(request));
  const nombre = cacheDe(url);
  if (nombre) evento.respondWith(desdeCache(nombre, request));
});
