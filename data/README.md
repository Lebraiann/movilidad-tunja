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

- **No hay coordenadas, trazados ni paradas.** Los puntos de paso son barrios, avenidas y sitios de referencia.
- `distanciaKm` es igual en ambos sentidos. Parece ser el recorrido completo: así la velocidad media da entre 12 y 25 km/h; si fuera un solo sentido, daría entre 24 y 50 km/h. Es una inferencia; la fuente no lo aclara.
- R8AT, R10 y R17 no reportan servicio en domingos y festivos.
- R2, R2T, R5, R8, R12 y R15A tienen una vuelta que no es el inverso de la ida. Puede ser un recorrido distinto o un error de la fuente.
