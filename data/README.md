# Datos de rutas de bus

Fuente: [Información Rutas de Buses del Municipio de Tunja](https://www.datos.gov.co/d/gcrn-dac6), Alcaldía de Tunja, publicada en Datos Abiertos Colombia bajo licencia [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Los archivos de `clean/` son una versión modificada y se distribuyen con la misma licencia.

**Los datos son de mayo de 2022.** Horarios, frecuencias y recorridos pueden haber cambiado.

| Archivo                     | Contenido                                     |
| --------------------------- | --------------------------------------------- |
| `raw/gcrn-dac6.json`        | Copia sin modificar de la fuente (52 filas)   |
| `raw/gcrn-dac6.fuente.json` | Procedencia, licencia y fechas                |
| `clean/rutas-buses.json`    | 26 rutas, cada una con ida y vuelta           |
| `clean/avisos.json`         | Inconsistencias que requieren revisión manual |

No edites `clean/` a mano: se regenera desde `raw/`.

```sh
npm run descargar -w @movilidad/datos
npm run limpiar -w @movilidad/datos
```

## Qué corrige la limpieza

- Une las filas de ida y vuelta de cada ruta, tras verificar que su operación coincide.
- Convierte horas con fecha ficticia (`1899-12-31T05:30`) a `HH:MM` y textos a números.
- Toma de la ida los tiempos dominicales que la fuente deja vacíos en la vuelta.
- Separa los puntos de paso y unifica sus nombres (`grin gills` pasa a `Green Hills`). El texto original se conserva en `nombreOriginal`.

## Limitaciones

- **La fuente no trae coordenadas, trazados ni paradas.** Los puntos de paso son barrios, avenidas y sitios de referencia.
- `distanciaKm` es igual en ambos sentidos. Parece ser el recorrido completo: así la velocidad media da entre 12 y 25 km/h; si fuera un solo sentido, daría entre 24 y 50 km/h. Es una inferencia; la fuente no lo aclara.
- R8AT, R10 y R17 no reportan servicio en domingos y festivos.
- R2, R2T, R5, R8, R12 y R15A tienen una vuelta que no es el inverso de la ida. Puede ser un recorrido distinto o un error de la fuente.

## Trazados

Los trazados son **estimaciones**, no recorridos oficiales. El dataset solo nombra puntos de paso, así que se ubican en el mapa y se unen por la red vial.

| Archivo                       | Contenido                                          |
| ----------------------------- | -------------------------------------------------- |
| `trazados/lugares.json`       | Coordenadas de cada punto de paso y su origen      |
| `trazados/ajustes.json`       | Recorridos corregidos con conocimiento local       |
| `trazados/trazados.geojson`   | Rutas que pasan los controles                      |
| `trazados/borradores.geojson` | Rutas trazadas con dudas: no usar en la aplicación |
| `trazados/pendientes.json`    | Rutas por revisar y el motivo                      |

Los tres últimos se generan con `npm run trazar -w @movilidad/datos`. GitHub muestra los `.geojson` como mapa.

Una ruta queda pendiente si falta ubicar un punto, si ida y vuelta se alejan más de 10 % de la distancia oficial, o si usa más de 1 km de la Avenida Circunvalar. Esa vía es una variante que el calculador prefiere por rápida y no por ser el recorrido del bus.

**Estado:** 3 rutas estimadas (R1, R3 y R4) y 23 pendientes. Pasar los controles no demuestra que el recorrido sea exacto. En R1, el paso por el centro está confirmado por conocimiento local.

Para corregir una ruta, agrega sus lugares a `lugares.json` y el orden de paso a `ajustes.json`.

Fuentes:

- Red vial y lugares: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), licencia ODbL, que aplica a los `.geojson`. Rutas calculadas con [OSRM](https://project-osrm.org/).
- Centros de barrio: [Información Barrios y veredas de Tunja](https://www.datos.gov.co/d/4ryc-k7fx), Alcaldía de Tunja, CC BY-SA 4.0.
