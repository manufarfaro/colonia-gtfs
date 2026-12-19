## Why

El [PRD §3.2](../../../docs/prd/mvp-v0.md#32-cobertura-de-datos) pide un GTFS Schedule mantenido a mano en `data/` y el [PRD §8.3](../../../docs/prd/mvp-v0.md#83-validación-de-datos) exige que valide sin errores. El feed publicado (v0.3.0) cumple eso, pero Mobility Database lo muestra con 1128 avisos: paradas lejos de su recorrido, viajes con paradas fuera de orden, tramos a velocidades imposibles y vigencia a punto de vencer. El spec `gtfs-static-data` no dice cómo se derivan posiciones, orden, horarios ni recorridos, así que cada refresh los resolvió distinto y nada impedía que los avisos volvieran. Además el CI valida con la versión 8.0.1 del Canonical Validator mientras Mobility Database usa la 9.0.1: un check verde no garantiza un reporte limpio.

Con 49 días de captura procesada (el feed anterior se armó con 16) hay evidencia suficiente para fijar las reglas y para modelar algo que antes no se veía: la línea 4 entra al Nuevo Hospital solo en parte de sus viajes.

## What Changes

- **Refresh del feed** desde la captura procesada al 2026-12-18: 121 → 166 viajes, vigencia hasta 2027-12-31 con los feriados de Uruguay 2027, `feed_version` 0.4.0.
- **Posición de paradas**: pasa a ser el punto de llegada sobre la calle por la que circula el recorrido, no el promedio de las posiciones reportadas.
- **Orden y horarios**: un único orden de paradas por patrón y horarios estrictamente crecientes.
- **Recorridos**: trazados sobre la red de calles de `colonia.osm.pbf`.
- **Variante Nuevo Hospital de la línea 4**: shapes `4-out-hospital` y `4-in-hospital` para los viajes que entran al predio.
- **Paradas sin viajes fuera del feed**: salen 15 paradas de las vueltas de cabecera que la captura procesada no asocia a ningún viaje.
- **Validador del CI a 9.0.1**, la versión con la que Mobility Database genera su reporte.
- **El spec se alinea con el feed** en tres puntos donde ya divergían: el sentido de `direction_id`, los `shape_id` de la línea 5 y la forma de declarar el servicio `holiday`.

Ningún cambio es **BREAKING** para consumidores: el formato de `trip_id`, las columnas y los identificadores de ruta se mantienen. Cambian coordenadas de paradas y se agregan dos `shape_id`.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `gtfs-static-data`: se agregan requisitos de derivación (posición de paradas, orden y horarios, recorridos, variante hospital de la línea 4, ventana de vigencia) y se modifican los de `direction_id`, shapes de la línea 5, inclusión de paradas, calendario y versión del validador.

## Impact

- **Datos**: `data/stops.txt`, `trips.txt`, `stop_times.txt`, `shapes.txt`, `calendar.txt`, `calendar_dates.txt`, `feed_info.txt`; `data/README.md` documenta las reglas.
- **Derivados**: `docs/stops.html` y `viewer/lib/shapes/canonical-shapes.ts`, regenerados con los scripts de `tooling/`.
- **CI**: `validate-gtfs.yml` y `release.yml` pasan a la versión 9.0.1 del Canonical Validator.
- **Tests**: `tooling/tests/test_reference_processed_data.py` deja de comparar coordenadas contra el promedio de la captura.
- **Bridge y viewer**: sin cambios de código. El bridge matchea contra los mismos `trip_id` y `original_trip_id`; el viewer dibuja la línea 4 con los shapes base `4-out` / `4-in`.
- **Publicación**: Mobility Database lee el asset del GitHub Release, no `main`; hace falta cortar `release/0.4.0` después del merge.
