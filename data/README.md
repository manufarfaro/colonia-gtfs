# `data/` — Static GTFS Schedule feed

Este directorio contiene los archivos GTFS Schedule canónicos del sistema de transporte urbano de Colonia del Sacramento, hasta donde el relevamiento avanzó. Es el contrato que consumen:

- **OpenTripPlanner** (el motor de planning del producto — ver el spec `otp-deployment`).
- **El bridge** para emitir GTFS-RT contra estos identificadores (ver el spec `bridge-gtfs-rt`).
- **Consumidores externos** vía el `gtfs.zip` publicado en GitHub Releases.

## Operadores evaluados

| Operador | Líneas en v0 | Estado del relevamiento |
|---|---|---|
| **Sol Antigua** | 3, 4, 5, 8 | Captura AVL activa desde 2026-05-13; data suficiente para `routes`, `stops`, `trips`, `stop_times`, `shapes`. |
| **ABC Coop** | — | Relevamiento pendiente; sin captura ni acuerdo todavía. Entra al feed en v0.1+. |

## Mantenimiento

Los archivos `.txt` se editan **a mano**, no se autogeneran. Las fuentes upstream son los CSV procesados que viven en infra privada externa al repo (PRD §3.2 y relevamiento §10.5). El flujo de update:

1. El operador externo (privado) refresca `data/processed/*.csv` con datos nuevos.
2. Editor humano traduce los CSV a `data/*.txt` aplicando las reglas del [spec](../openspec/specs/gtfs-static-data/spec.md): `direction_id` derivado de `tra`, `trip_id` sintético + `original_trip_id` = `srv` del operador, omitir stops de confianza baja, etc. Ver [Reglas de derivación](#reglas-de-derivación) para los criterios que aplica el refresh vigente.
3. Sanity check local antes de pushear (desde la raíz del repo):
   ```bash
   uv run --directory tooling python scripts/build_gtfs_zip.py
   uv run --directory tooling python scripts/validate_gtfs.py
   ```
4. Commit con mensaje `data: refresh GTFS Schedule from processed CSV YYYY-MM-DD`.
5. Push → el CI corre el MobilityData Canonical Validator (`.github/workflows/validate-gtfs.yml`), fijado en la misma versión que usa Mobility Database para su reporte del feed (hoy `9.0.1`).

## Reglas de derivación

Criterios aplicados en el refresh `2026-12-18` (49 días de captura; 35 hábiles, 6 sábados, 6 domingos, 2 feriados). Cada regla existe porque el dato crudo, usado tal cual, generaba avisos del Canonical Validator o recorridos visiblemente incorrectos.

**Paradas (`stops.txt`)**

- Entran solo las paradas de confianza alta o media que quedan referenciadas por algún viaje.
- La posición es el **punto de llegada**: el lugar donde se concentran los primeros reportes de esa parada. El equipo de a bordo emite una posición en el momento en que pasa a reportarla, y en la mayoría de las paradas esas posiciones caen sobre un mismo punto (cerca de la mitad de las pasadas a menos de 10 m). Ese punto se proyecta sobre la calle por la que circula el recorrido que sirve a la parada y se corre 5 m hacia la derecha del sentido de marcha. Donde no hay tal concentración (11 paradas, en general de paso sin detención) se usa el punto medio entre el último reporte de la parada anterior y el primero de esta. El promedio de todas las posiciones reportadas (`lat_mean`/`lon_mean` del CSV) cae a mitad de camino hacia la parada siguiente y se contamina con valores atípicos; en algunas paradas quedaba a más de 500 m de la calle.
- Control de consistencia: las paradas del mismo nombre en sentidos opuestos quedan a una mediana de 27 m entre sí (104 m en el feed anterior).
- La parada 183 (Nuevo Hospital) tiene dos puntos de detención según la línea, a unos 280 m uno del otro. Se publica el de mayor uso, que queda sobre el recorrido de todas las líneas que la sirven.
- Una parada que solo aparece como cola del viaje anterior, sin evento de llegada observable, no se publica (hoy: 136 en la línea 4 hacia Centro).

**Viajes y horarios (`trips.txt`, `stop_times.txt`)**

- Un viaje por template `(línea, sentido, servicio, salida)` con `stop_times` inferibles en el CSV.
- El orden de paradas es único por patrón `(línea, sentido)`: orden por offset mediano agrupando todos los viajes del patrón, corregido por la precedencia observada en las pasadas. Antes cada viaje traía su propio orden y aparecían zigzags contra el shape.
- Los horarios parten del offset mediano de cada viaje y se ajustan por mínimos cuadrados para que sean crecientes y respeten un tiempo mínimo de viaje equivalente a 60 km/h entre paradas. Como se redondean al segundo, en tramos de pocos segundos la velocidad en línea recta queda algo por encima (máximo del feed: 66 km/h).
- Una parada observada en al menos la mitad de los viajes de un patrón y servicio se completa en los viajes donde faltó, interpolando por distancia entre las paradas vecinas observadas. No se extrapola más allá de la primera y la última parada observadas de cada viaje.
- Se descartan las paradas vistas en menos del 15% de los viajes del patrón y las que pertenecen al sentido contrario de la misma línea.

**Variante Nuevo Hospital de la línea 4**

La línea 4 entra al Nuevo Hospital solo cuando las líneas 3 y 8 no circulan: hábiles en los primeros y últimos viajes del día, y sábados y domingos completos. Un viaje se modela con la variante (`4-out-hospital` / `4-in-hospital`, parada 183 incluida) cuando en al menos la mitad de los días capturados el vehículo entró al predio; el resto usa `4-out` / `4-in` sin la parada.

**Recorridos (`shapes.txt`)**

Cada shape es el camino sobre la red de calles de `colonia.osm.pbf` que une, en orden, las paradas del patrón, prefiriendo las calles con pasadas observadas de ese mismo patrón. Los shapes anteriores copiaban una única pasada muestreada cada 30 s y cortaban esquinas.

**Cobertura pendiente**

- **Feriados:** solo hay dos días capturados (ambos feriados laborables), así que el servicio `holiday` tiene tres viajes. En esos dos días el operador corrió prácticamente el horario de día hábil sin la línea 5.
- **Vueltas de cabecera:** las paradas del circuito de El General y del extremo de Real de San Carlos se recorren antes de la hora de salida programada del viaje siguiente y hoy quedan fuera de los `stop_times`.
- **Línea 5:** tres viajes en días hábiles, con pocas pasadas; sus horarios y recorridos son los menos firmes del feed.

## Tarifas

`fare_attributes.txt` modela el boleto urbano base publicado por Sol Antigua:
`fare_id = standard`, `price = 40.00`, `currency_type = UYU`,
`payment_method = 0`, `transfers = 0`.

La lista pública de precios también menciona boletos B ($45, 2 zonas),
boletos C ($55, combinado), abonos de 40 boletos y tarjeta ($200). El feed v0
no modela esos productos porque todavía no tiene zonas tarifarias ni reglas de
combinación; `fare_rules.txt` aplica la tarifa A de 1 zona a las rutas urbanas
3, 4, 5 y 8.

Si se agregan zonas tarifarias:

1. Agregar `zone_id` en `stops.txt` o las reglas necesarias en GTFS Fares.
2. Crear filas adicionales en `fare_attributes.txt` para B/C.
3. Extender `fare_rules.txt` con las reglas de aplicación por ruta/zona.

## Archivos

| Archivo | Contenido |
|---|---|
| `agency.txt` | Sol Antigua: ID, nombre, URL, teléfono, email |
| `stops.txt` | 115 paradas (alta + media confianza del relevamiento, con viajes asociados) |
| `routes.txt` | Cuatro líneas urbanas: 3, 4, 5, 8 |
| `trips.txt` | 166 templates, `trip_id` sintético + `original_trip_id` |
| `stop_times.txt` | Tiempos inferidos por offsets medianos (relevamiento §7) |
| `calendar.txt` | Tres servicios semanales: `weekday`, `saturday`, `sunday` (`holiday` existe solo vía `calendar_dates.txt`) |
| `calendar_dates.txt` | Feriados UY 2026 y 2027 como excepciones |
| `shapes.txt` | 11 shapes (2 por L3/L8, 4 para L4 con la variante hospital, 3 para L5) |
| `feed_info.txt` | Publisher, versión, contacto |
| `fare_attributes.txt` + `fare_rules.txt` | Tarifa única (placeholder o confirmada) |
| `colonia.osm.pbf` | Recorte OSM de Colonia urbano para el walking graph de OTP |

Build artefacts (no en git):

- `output/gtfs.zip` — empaquetado producido por `scripts/build-gtfs-zip.sh`.

## Licencia

El contenido de este directorio y el `gtfs.zip` publicado en GitHub Releases se distribuyen bajo [CC BY 4.0](LICENSE). Si reutilizás el feed (consumo directo, derivados, mashups), atribuí a `colonia-gtfs` con link al repo. El código del resto del monorepo está bajo MIT — ver [`/LICENSE`](../LICENSE).
