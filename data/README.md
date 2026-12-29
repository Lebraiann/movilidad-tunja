# Datos

## Rutas de bus

Fuente: **Decreto 0086 de 2026** de la Alcaldía de Tunja, que adopta las 26 rutas del transporte colectivo (R1 a R26). El PDF es una imagen escaneada; la transcripción está en `decreto/rutas.json`, con la página de cada ficha y la huella del archivo para poder contrastarla.

| Archivo                     | Contenido                                                        |
| --------------------------- | ---------------------------------------------------------------- |
| `decreto/rutas.json`        | Longitud, duración, frecuencia, flota y calles de cada ruta      |
| `trazados/trazados.geojson` | Recorrido estimado de cada ruta y sentido                        |
| `trazados/revision.json`    | Resultado de los controles: aceptada o no, y qué calles faltaron |
| `trazados/nombres.json`     | Nombres del decreto que en OpenStreetMap se escriben distinto    |
| `trazados/lugares.json`     | Coordenadas de los lugares que nombra el decreto                 |
| `ciudad/limite.geojson`     | Límite del municipio, para rechazar reportes de fuera            |
| `ciudad/sitios.json`        | Barrios, lugares y cruces de calles para el buscador             |
| `ciudad/calles.json`        | Red vial compacta, para calcular distancias en taxi y caminatas  |

### Cómo se traza una ruta

El decreto nombra calles, no coordenadas. El trazador busca el camino más corto que pasa **en orden** por esas calles sobre la red vial de OpenStreetMap y respeta el sentido de las vías. Lo que no existe en el mapa se declara en `revision.json`; no se inventa.

Una ruta se acepta si cumple ambas condiciones:

- La ida más la vuelta difiere como máximo un 15 % de la longitud del decreto.
- Cada sentido pasa por al menos el 80 % de las calles y lugares ubicados.

**Estado:** 23 rutas aceptadas. R5, R14 y R24 quedan pendientes y la aplicación no las dibuja.

### Limitaciones

- Los trazados son **estimaciones**. Pasar los controles no demuestra que el recorrido sea exacto.
- El decreto fija la operación autorizada; en la calle puede variar.
- La Alcaldía no publica paradas oficiales. Por eso no se genera un GTFS: el formato las exige, y habría que inventarlas.
- Las frecuencias son para días hábiles. No hay cifras oficiales para fines de semana.

### Regenerar

```sh
npm run descargar -w @movilidad/datos  # OpenStreetMap y barrios, en data/osm (no se versiona)
npm run trazar -w @movilidad/datos     # tarda unos 5 minutos
npm run ciudad -w @movilidad/datos
```

OpenStreetMap cambia a diario: tras descargar de nuevo, un trazado puede variar.

## Licencias

- Trazados, sitios, calles y límite: derivados de © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), licencia ODbL.
- Centros de barrio: [Información Barrios y veredas de Tunja](https://www.datos.gov.co/d/4ryc-k7fx), Alcaldía de Tunja, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
