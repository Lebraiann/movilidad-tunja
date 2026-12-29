# Movilidad Tunja

Plataforma de movilidad urbana para Tunja, Boyacá. Busca resolver un problema concreto: la ciudad no tiene información pública y actualizada sobre por dónde pasan sus buses ni cuándo.

> Proyecto en desarrollo. La hoja de ruta indica qué está listo y qué falta.

## Qué ofrecerá

- **Cómo llegar de A a B** combinando caminata y bus.
- **Reportes ciudadanos** en tiempo real sobre desvíos, trancones y ocupación.
- **Alternativas de transporte** cuando la frecuencia de buses es baja.
- **Consulta sin conexión** de rutas desde el celular.

## Tecnologías

En uso: TypeScript, Vitest, ESLint, Docker Compose y GitHub Actions.

Previstas: NestJS, Next.js (PWA), PostgreSQL con PostGIS y Redis.

## Seguridad

- Escaneo de secretos antes de cada commit y en integración continua.
- Base de datos y Redis accesibles solo desde el equipo local en desarrollo.
- Las ubicaciones de los reportes se publicarán con precisión reducida y sin historial por usuario.

## Hoja de ruta

- [x] Monorepo con linter, pruebas, escaneo de secretos e integración continua
- [x] Datos oficiales de rutas limpios y documentados
- [ ] Trazado geográfico de rutas y conversión a GTFS
- [ ] API con autenticación, límites de uso y planificador de viajes
- [ ] PWA con mapa interactivo y modo sin conexión
- [ ] Reportes en tiempo real y viajes compartidos universitarios
- [ ] Auditoría de seguridad y despliegue

## Puesta en marcha

Requiere Node.js 24 o superior y Docker.

1. Instala las dependencias con `npm install`.
2. Copia `.env.example` a `.env` y define las dos contraseñas.
3. Levanta PostgreSQL + PostGIS y Redis con `npm run infra:up`.

| Comando              | Qué hace                                              |
| -------------------- | ----------------------------------------------------- |
| `npm run check`      | Formato, linter, tipos, pruebas y escaneo de secretos |
| `npm run format`     | Aplica formato a todo el código                       |
| `npm run infra:up`   | Levanta la base de datos y Redis                      |
| `npm run infra:down` | Detiene los servicios (conserva los datos)            |

## Estructura

- `packages/shared`: tipos y lógica compartidos entre frontend y backend.
- `packages/datos`: descarga y limpieza de las rutas de bus.
- `data/`: datos crudos y limpios, con su [documentación](data/README.md).
- `apps/`: aquí irán la API y la PWA.
