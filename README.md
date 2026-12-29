# Movilidad Tunja

Plataforma de movilidad urbana para Tunja, Boyacá. Responde a un problema concreto: es difícil saber qué bus sirve para llegar a un sitio, por dónde pasa y cada cuánto.

![Viaje en bus de la UPTC a la Plaza de Bolívar](docs/capturas/viaje.jpg)

| A bordo de un bus                            | Modo oscuro                                              | Celular                                        |
| -------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------- |
| ![Cámara a bordo](docs/capturas/a-bordo.jpg) | ![Rutas en modo oscuro](docs/capturas/ciudad-oscuro.jpg) | ![Vista en celular](docs/capturas/celular.jpg) |

> Demostración funcional que corre en tu equipo. Todavía no está desplegada. Los recorridos son estimaciones a partir del decreto oficial y los buses del mapa son una simulación.

## Qué hace

- **Cómo llegar:** combina caminata, bus y hasta un transbordo, con tiempo y pasaje estimados.
- **23 de las 26 rutas** del Decreto 0086 de 2026 sobre un mapa 3D con relieve y edificios. Las otras tres no pasaron los [controles de calidad](data/README.md) y no se dibujan.
- **Taxi:** calcula la tarifa oficial con sus recargos y abre Uber, inDrive o WhatsApp. Avisa cuando pasan pocos buses o ya no hay servicio.
- **Avisos en vivo:** trancones, desvíos y buses llenos, que vencen solos y se confirman con votos.
- **Cupos universitarios:** carro compartido solo para correos `.edu.co` verificados.
- **Compartir viaje:** enlace cifrado de un solo uso para que un familiar vea por dónde vas.
- **Sin conexión:** se instala como aplicación y conserva las rutas, los viajes guardados y el mapa ya visto.

## Puesta en marcha

Requiere Node.js 24 o superior. No hace falta Docker ni crear cuentas en ningún servicio.

1. Instala las dependencias con `npm install`.
2. Ejecuta `npm run demo`.
3. Abre <http://localhost:3000>. El primer arranque prepara la base de datos y tarda cerca de medio minuto.

En la demostración no se envían correos: el código de verificación aparece en pantalla. La documentación de la API está en <http://localhost:4000/api/docs>.

| Comando              | Qué hace                                              |
| -------------------- | ----------------------------------------------------- |
| `npm run demo`       | Compila y abre la web y la API                        |
| `npm run dev`        | Lo mismo, con recarga al editar                       |
| `npm run check`      | Formato, linter, tipos, pruebas y escaneo de secretos |
| `npm run build`      | Compila todo para producción                          |
| `npm run infra:up`   | Levanta PostgreSQL con PostGIS y Redis en Docker      |
| `npm run infra:down` | Los detiene y conserva los datos                      |

Para usar otro puerto, define `PUERTO_WEB`. Las demás variables están en [.env.example](.env.example).

## Despliegue

La [guía de despliegue](docs/despliegue.md) explica cómo publicarla en Vercel, Railway y Supabase.

## Arquitectura

```mermaid
flowchart LR
  subgraph Navegador
    UI[Next.js + MapLibre + three.js]
    SW[Service Worker + IndexedDB]
  end
  UI --- SW
  UI -->|/api, mismo dominio| API[API NestJS]
  UI <-->|WebSocket| API
  API --> PG[(PostgreSQL + PostGIS)]
  API --> R[(Redis)]
  DEC[Decreto 0086 de 2026] --> TRZ[Trazador]
  OSM[OpenStreetMap] --> TRZ
  TRZ -->|GeoJSON versionado| API
  TRZ --> UI
```

En la demostración, PostgreSQL corre embebido (PGlite) y los contadores de uso viven en memoria. Con `DATABASE_URL` y `REDIS_URL` se usan los servidores reales.

- `apps/web`: interfaz y mapa 3D.
- `apps/api`: planificador, cuentas, avisos, cupos y viajes compartidos.
- `packages/shared`: contrato de la API, tarifas, festivos y horarios.
- `packages/datos`: trazador de rutas sobre la red vial.
- `data/`: datos versionados, con sus [fuentes y limitaciones](data/README.md).

## Seguridad y privacidad

- **Sesiones:** token de acceso de 15 minutos y renovación rotativa en cookies `HttpOnly`, `Secure` y `SameSite=Strict`. Reutilizar un token de renovación cierra la sesión.
- **Contraseñas:** Argon2id. Los códigos de verificación vencen y se anulan tras cinco intentos.
- **Permisos:** todo exige sesión salvo lo marcado como público; además, políticas de fila (RLS) en PostgreSQL.
- **Entradas:** esquemas estrictos con Zod, consultas parametrizadas y verificación de origen contra CSRF.
- **Abuso:** límites por IP y por cuenta, y Cloudflare Turnstile en el registro cuando se configura.
- **Ubicación:** los avisos guardan una celda de unos 150 m, no el punto exacto. No hay historial de viajes. Al compartir un viaje, la llave va en el fragmento del enlace y nunca llega al servidor.
- **Proceso:** escaneo de secretos en cada commit y auditoría de dependencias en integración continua.

En producción, la API solo atiende a la web, mediante una clave compartida. El servidor delante de la web debe sobrescribir `X-Forwarded-For`, como hace Vercel; si no, un cliente podría falsear su IP y evadir los límites.

## Hoja de ruta

- [x] Rutas del decreto vigente trazadas con control de calidad
- [x] Mapa 3D, planificador de viajes y tarifas
- [x] API con cuentas, permisos y límites de uso
- [x] Avisos en tiempo real, cupos universitarios y viaje compartido
- [x] Aplicación instalable con consulta sin conexión
- [x] Pruebas automáticas de seguridad de la API
- [ ] Despliegue público
- [ ] Rutas R5, R14 y R24
- [ ] Paradas oficiales y GTFS, cuando existan datos públicos
- [ ] Inicio de sesión con proveedores externos
- [ ] Tiempo real con varias instancias de la API

## Créditos

Rutas: Decreto 0086 de 2026, Alcaldía de Tunja. Calles y lugares: © colaboradores de OpenStreetMap (ODbL). Barrios: Alcaldía de Tunja en datos.gov.co (CC BY-SA 4.0). Mapa: OpenMapTiles y OpenFreeMap. Relieve: Terrain Tiles.
