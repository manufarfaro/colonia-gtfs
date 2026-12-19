## Context

Ver `proposal.md` para la motivación. La captura procesada entrega, por parada, el promedio de las posiciones reportadas y, por viaje, offsets medianos respecto de la hora de salida. Tres propiedades de esa fuente explican los avisos:

- La etiqueta de parada que reporta el vehículo es la **última parada alcanzada**: cambia al llegar y se mantiene hasta la siguiente. El promedio de todas las posiciones con esa etiqueta cae entonces a mitad de camino hacia la parada siguiente y, con valores atípicos, a cientos de metros de la calle.
- En el momento en que la etiqueta cambia, el equipo de a bordo emite una posición adicional. En 104 de las 115 paradas esos primeros reportes se concentran sobre un mismo punto.
- La posición se muestrea cada 30 s. Cada viaje ve las paradas en un orden levemente distinto según dónde cayó la muestra, y una sola pasada usada como recorrido corta todas las esquinas.
- El operador asigna la hora de salida del viaje siguiente mientras el vehículo todavía recorre la vuelta de cabecera.

## Goals / Non-Goals

**Goals:**

- Reglas de derivación explícitas y comprobables, de modo que el próximo refresh produzca el mismo tipo de feed.
- Cero avisos del Canonical Validator en la versión que usa Mobility Database.
- Que el CI y Mobility Database midan lo mismo.

**Non-Goals:**

- Modelar feriados con datos propios. Solo hay dos feriados capturados, ambos laborables.
- Recuperar las paradas de las vueltas de cabecera. Requiere que la captura procesada asocie esas visitas a un viaje.
- Hacer fallar el CI por avisos `WARNING`. El comportamiento del workflow no cambia, solo la versión.
- Automatizar la generación de `data/*.txt` dentro del repo: sigue vigente el requisito de edición manual.

## Decisions

**D-01. La parada se ubica en su punto de llegada.**
Se toma el punto donde se concentran los primeros reportes de la parada (al menos el 15% de las pasadas de un patrón a menos de 10 m; sin evento de llegada esa proporción ronda el 5%), se proyecta sobre la calle por la que circulan los patrones que la sirven y se corre 5 m hacia la derecha del sentido de marcha. Cuando no hay concentración se usa el punto medio entre el último reporte de la parada anterior y el primero de esta. Alternativas descartadas: la mediana de todas las posiciones con la etiqueta, que elimina los atípicos pero conserva el sesgo hacia la parada siguiente; y el punto medio para todas las paradas, que queda unos 95 m antes de la parada allí donde existe el reporte de llegada. Se comprobó con las paradas del mismo nombre en sentidos opuestos: quedan a una mediana de 27 m entre sí con esta regla, contra 192 m con el punto medio y 104 m en el feed anterior. La parada 183 tiene dos puntos de llegada según la línea, a 280 m; se publica el de más pasadas, que está sobre el recorrido de todas. La proyección usa solo las pasadas de los patrones que sirven a la parada, porque con las de toda la flota una parada de ida podía quedar anclada a la calle del sentido contrario.

**D-02. Un orden canónico por patrón, no por viaje.**
El orden sale del offset mediano agrupando todos los viajes del patrón y se corrige con la precedencia observada entre pares de paradas en las pasadas, que resultó unánime en todos los casos revisados. Alternativa descartada: ordenar cada viaje por sus propios offsets; es lo que producía `stops_match_shape_out_of_order`.

**D-03. Horarios por ajuste de mínimos cuadrados con piso de tiempo de viaje.**
Dado el orden canónico, los offsets se ajustan para que sean crecientes y respeten un tiempo mínimo equivalente a 60 km/h sobre la distancia entre paradas, minimizando el desplazamiento respecto de lo observado. Alternativa descartada: empujar hacia adelante cada horario que viola el orden; acumulaba varias horas de corrimiento sumando todos los viajes. Los horarios se redondean al segundo, por lo que en tramos de pocos segundos la velocidad implícita en línea recta puede superar el piso: el máximo del feed es 66 km/h y el spec fija la cota en 80 km/h.

**D-04. Completar paradas solo entre vecinas observadas.**
Una parada vista en al menos la mitad de los viajes de un patrón y servicio se agrega a los viajes donde faltó, interpolando por distancia. No se extrapola antes de la primera ni después de la última parada observada del viaje. Las paradas vistas en menos del 15% de los viajes del patrón se descartan como ruido de etiquetado.

**D-05. La variante hospital se decide por posición, no por etiqueta.**
Un viaje de la línea 4 usa la variante cuando en al menos la mitad de los días capturados el vehículo pasó por el predio del hospital. La etiqueta de la parada 183 no sirve como criterio: aparece en pasadas que no entran y falta en otras que sí. Resultado: 79 de los 138 viajes de la línea 4 (todos los de sábado y domingo, 9 de día hábil en los extremos del día, 1 de feriado).

**D-06. Recorridos por la red de calles.**
Cada shape es el camino sobre `colonia.osm.pbf` que une en orden las paradas del patrón, con preferencia por las calles que tienen pasadas observadas de ese mismo patrón. Alternativa descartada: una curva mediana de las pasadas; se enredaba en rotondas y en los tramos que se recorren en ambos sentidos.

**D-07. El spec adopta la convención que ya usan el feed y el bridge.**
El spec decía `direction_id = 1` para la ida (`tra = 1`), pero el feed y el bridge usan `0` desde el primer release. Cambiar los datos rompería el match del bridge y los identificadores publicados; se corrige el texto. Lo mismo con los `shape_id` de la línea 5 (`5-out`, `5-in`, `5-in-direct`) y con `holiday`, que vive solo en `calendar_dates.txt` porque una fila sin días activos en `calendar.txt` genera un aviso del validador.

**D-08. Validador 9.0.1 en CI y en release.**
Es la versión con la que Mobility Database produce el reporte del feed. El comportamiento del workflow (falla con `ERROR`, informa `WARNING`) no cambia.

## Risks / Trade-offs

- [Salen 15 paradas que v0.3.0 publicaba] → Estaban servidas por entre 1 y 11 viajes y sus posiciones no eran confiables. Queda documentado como cobertura pendiente en `data/README.md`.
- [El 25/12 y el 1/1 el feed ofrece solo 3 viajes] → Igual que en v0.3.0. Decisión de producto pendiente: asumir horario de día hábil en feriados laborables requiere confirmarlo con el operador.
- [Los feriados trasladables de 2027 se cargaron por la regla de corrimiento a lunes] → Revisar contra el calendario oficial cuando se publique.
- [El viewer dibuja la línea 4 siempre con el recorrido base] → `build_canonical_shapes.py` solo lee `{línea}-out` y `{línea}-in`. La planificación en OTP sí usa la variante correcta por viaje.
- [La línea 5 tiene pocas pasadas] → `5-in-direct` es el recorrido menos firme (83% de los puntos GPS a menos de 30 m, contra 91–98% en el resto).

## Migration Plan

1. Merge de este cambio a `main`.
2. Abrir y mergear `release/0.4.0`: el workflow de release publica `gtfs.zip`.
3. Mobility Database toma el asset nuevo en su siguiente ciclo diario.

Rollback: revertir el commit de datos y, si el release ya salió, publicar un `0.4.1` con el feed anterior (no se sobrescriben tags).

## Open Questions

- ¿Los feriados laborables deben publicar el horario de día hábil sin la línea 5? No cambia este cambio: se resolvería con filas nuevas en `trips.txt` bajo las mismas reglas.
