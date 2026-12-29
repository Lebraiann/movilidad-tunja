# Movilidad Tunja

Plataforma de movilidad urbana para Tunja, Boyacá. Busca resolver un problema concreto: la ciudad no tiene información pública y actualizada sobre por dónde pasan sus buses ni cuándo.

> Proyecto en desarrollo. La hoja de ruta indica qué está listo y qué falta.

![Ruta R1 sobre el mapa 3D de Tunja](docs/capturas/ruta-claro.jpg)

| A bordo de un bus                            | Modo oscuro                                              | Celular                                        |
| -------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------- |
| ![Cámara a bordo](docs/capturas/a-bordo.jpg) | ![Rutas en modo oscuro](docs/capturas/ciudad-oscuro.jpg) | ![Vista en celular](docs/capturas/celular.jpg) |

## Qué hace hoy

- Mapa 3D de la ciudad con relieve, edificios y las rutas R1, R3 y R4 en ambos sentidos.
- Buses animados según la frecuencia oficial. Son una simulación, no su ubicación real.
- Cámara a bordo del bus, horarios, frecuencias y pasaje vigente a cada hora.
- Tema claro y oscuro, y enlaces directos a cada ruta, como `/#R1`.

Las demás rutas aparecerán cuando su trazado pase los [controles de calidad](data/README.md).

## Qué ofrecerá

- **Cómo llegar de A a B** combinando caminata y bus.
- **Reportes ciudadanos** en tiempo real sobre desvíos, trancones y ocupación.
- **Alternativas de transporte** cuando la frecuencia de buses es baja.
- **Consulta sin conexión** de rutas desde el celular.

## Tecnologías

En uso: TypeScript, Next.js, React, Tailwind CSS, MapLibre GL, three.js, Vitest, ESLint, Docker Compose y GitHub Actions.

Previstas: NestJS, PostgreSQL con PostGIS y Redis.

## Seguridad

- Escaneo de secretos antes de cada commit y en integración continua.
- Base de datos y Redis accesibles solo desde el equipo local en desarrollo.
- Las ubicaciones de los reportes se publicarán con precisión reducida y sin historial por usuario.

## Hoja de ruta

- [x] Monorepo con linter, pruebas, escaneo de secretos e integración continua
- [x] Datos oficiales de rutas limpios y documentados
- [ ] Trazado geográfico de rutas y conversión a GTFS
- [x] Mapa 3D interactivo con las primeras rutas
- [ ] API con autenticación, límites de uso y planificador de viajes
- [ ] PWA con modo sin conexión
- [ ] Reportes en tiempo real y viajes compartidos universitarios
- [ ] Auditoría de seguridad y despliegue

## Puesta en marcha

Requiere Node.js 24 o superior.

1. Instala las dependencias con `npm install`.
2. Abre el mapa con `npm run dev` en <http://localhost:3000>.

La base de datos aún no la usa la web. Para levantarla hace falta Docker:

1. Copia `.env.example` a `.env` y define las dos contraseñas.
2. Levanta PostgreSQL + PostGIS y Redis con `npm run infra:up`.

| Comando              | Qué hace                                              |
| -------------------- | ----------------------------------------------------- |
| `npm run dev`        | Abre la web en modo desarrollo                        |
| `npm run build`      | Compila la web para producción                        |
| `npm run check`      | Formato, linter, tipos, pruebas y escaneo de secretos |
| `npm run format`     | Aplica formato a todo el código                       |
| `npm run infra:up`   | Levanta la base de datos y Redis                      |
| `npm run infra:down` | Detiene los servicios (conserva los datos)            |

## Estructura

- `apps/web`: mapa 3D de rutas.
- `packages/shared`: tipos y lógica compartidos entre frontend y backend.
- `packages/datos`: descarga y limpieza de las rutas de bus.
- `data/`: datos crudos y limpios, con su [documentación](data/README.md).

## Créditos

Rutas: Alcaldía de Tunja, en datos.gov.co. Mapa: © OpenStreetMap, OpenMapTiles y OpenFreeMap. Relieve: Terrain Tiles.
