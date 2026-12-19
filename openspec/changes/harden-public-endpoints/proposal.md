## Why

El [PRD §6.4](../../../docs/prd/mvp-v0.md#64-boundaries-públicas-vs-privadas) define al `viewer` como la única superficie pública del stack y al AVL del operador como un upstream que no controlamos, y el [PRD §10.2](../../../docs/prd/mvp-v0.md#102-diferidas-a-versiones-posteriores) deja abierta la URL pública para v0.1. Una revisión de seguridad del código encontró que ambas fronteras aceptan hoy entradas sin acotar: cualquier cliente puede hacer crecer sin límite la memoria del `viewer` y multiplicar consultas contra OTP, y una respuesta anómala del AVL puede terminar publicada en el feed GTFS-RT. Conviene cerrarlo antes de que el demo salga de un entorno cerrado.

## What Changes

- **Identificadores de ruta validados antes de tocar OTP.** `GET /api/lines/:lineId`, `GET /api/lines/:lineId/vehicles` y `GET /api/stops/:stopId/arrivals` rechazan con el `404` que ya devuelven para "no existe" cualquier identificador que no tenga forma de identificador GTFS (caracteres y largo acotados), sin emitir ninguna consulta upstream.
- **Caché de líneas acotada.** La caché en memoria de `/api/lines/:lineId` pasa a tener un máximo de entradas; hoy la clave la elige el cliente y las entradas vencidas nunca se liberan.
- **`POST /api/plan` con límites.** El body se rechaza con `413` si supera 8 KiB, y las coordenadas fuera de rango geográfico se rechazan con el `400` existente.
- **Cabeceras de seguridad en todas las respuestas del `viewer`**: anti-sniffing, anti-framing, política de referrer y de permisos, y una CSP mínima que no restringe scripts (el canvas de Google Maps sigue funcionando igual). Se deja de anunciar el framework (`X-Powered-By`).
- **El `bridge` trata la respuesta del AVL como entrada no confiable**: tope de tamaño de respuesta, sin expansión de entidades XML, y descarte de markers con coordenadas no numéricas o fuera de rango o con fecha inexistente, en lugar de publicarlos.
- **Contenedores sin root.** Las imágenes de `viewer` y `bridge` corren con el usuario `node`, y la imagen base de Node sube al último parche de la línea 26.

No hay cambios **BREAKING**: los clientes que envían identificadores y bodies válidos reciben exactamente las mismas respuestas.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `viewer-shell-and-api`: se agregan requisitos de validación de identificadores de ruta, tope de la caché de líneas, límites del body de `/api/plan`, cabeceras de seguridad y usuario no root del contenedor.
- `bridge-gtfs-rt`: se agregan requisitos sobre el tratamiento de la respuesta del AVL como entrada no confiable y sobre el usuario no root del contenedor.

## Impact

- **Código (`viewer/`)**: `lib/validation/` (esquemas de identificadores, rangos de coordenadas), `lib/util/ttl-cache.ts` (tope de entradas), `lib/http/` (lectura de body con tope), los cuatro route handlers bajo `app/api/`, `next.config.ts` (cabeceras), `Dockerfile`.
- **Código (`bridge/`)**: `src/poller/avl-parser.ts`, `src/poller/poller.service.ts`, `src/main.ts`, `Dockerfile`.
- **API**: nuevos casos de error (`413 payload_too_large` en `/api/plan`; `404` para identificadores mal formados). El resto del contrato no cambia.
- **Operación**: los contenedores dejan de correr como root; los volúmenes montados en solo lectura (`data/`, fixtures) siguen siendo legibles por cualquier usuario.
- **Dependencias**: ninguna nueva.
