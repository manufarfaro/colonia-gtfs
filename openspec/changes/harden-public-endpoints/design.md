## Context

Ver `proposal.md` para la motivación. Estado actual relevante:

- Los route handlers del `viewer` pasan `lineId` y `stopId` tal cual llegan en la URL como variables de GraphQL. No hay inyección posible (son variables, no interpolación), pero cada valor distinto dispara una consulta a OTP y, en el caso de las líneas, una entrada nueva en una caché `Map` que solo se libera cuando se vuelve a pedir la misma clave.
- `POST /api/plan` lee el body con `req.json()`, que en un route handler de App Router no tiene tope de tamaño.
- `next.config.ts` no declara cabeceras; Next anuncia `X-Powered-By` por defecto.
- El `bridge` baja la respuesta del AVL sin tope de tamaño y convierte `lat`/`lon`/`fec`/`hor` con `parseFloat` y `new Date`, sin comprobar el resultado.
- Ninguno de los dos `Dockerfile` declara `USER`.

## Goals / Non-Goals

**Goals:**

- Que ningún parámetro controlado por el cliente pueda hacer crecer memoria ni generar consultas upstream sin tope.
- Que un valor anómalo del AVL no llegue al feed GTFS-RT ni tumbe el poll completo.
- Bajar el impacto de un compromiso del proceso (usuario no root) y de errores de integración en el navegador (cabeceras).

**Non-Goals:**

- Rate limiting por IP. Depende de dónde termine TLS y de qué proxy se ponga delante cuando haya URL pública; se decide con esa pieza.
- Una CSP que restrinja `script-src`. Google Maps JS carga scripts, estilos inline y workers desde varios orígenes; una política estricta requiere probarla contra el mapa real con nonces. Queda como trabajo aparte.
- HSTS. Le corresponde a quien termina TLS, no al contenedor que sirve HTTP plano.
- Cambiar el contrato de `/api/healthz` (sigue exponiendo `next_version`, como pide el spec).

## Decisions

**D-01. Identificador inválido responde igual que identificador inexistente (`404`).**
El contrato ya define `404 line_not_found` / `stop_not_found`. Reusarlo evita un código de error nuevo que los clientes tendrían que manejar y no le da a quien sondea una forma de distinguir "mal formado" de "no existe". Alternativa descartada: `400 invalid_request`, más preciso pero amplía el contrato sin beneficio para el cliente legítimo. Formas aceptadas: `lineId` = 1 a 16 caracteres de `[A-Za-z0-9_-]`; `stopId` = 1 a 64 caracteres de `[A-Za-z0-9_.:-]` (cubre los `gtfsId` con prefijo de feed que usa OTP, por ejemplo `1:121`).

**D-02. La caché se acota por cantidad de entradas, no solo por validación.**
Con D-01 el espacio de claves sigue siendo enorme (62^16). El tope (64 entradas) se aplica al insertar: primero se purgan las vencidas y, si sigue llena, se descarta la más antigua. `Map` conserva el orden de inserción, así que no hace falta otra estructura. Alternativa descartada: una lista blanca con las líneas `3, 4, 5, 8`; acoplaría el `viewer` al contenido del feed y habría que tocar código al sumar un operador.

**D-03. El tope del body se aplica mientras se lee, no confiando en `Content-Length`.**
Se rechaza temprano si `Content-Length` declara más de 8 KiB y, además, se corta la lectura del stream al superar el tope (cubre `Transfer-Encoding: chunked` y cabeceras mentirosas). Un body de plan válido pesa unos 120 bytes; 8 KiB deja margen de sobra. Respuesta: `413 { error: "payload_too_large" }`.

**D-04. Cabeceras desde `next.config.ts`, con una CSP que no toca scripts.**
`headers()` aplica a todas las rutas, incluidas las de API y los estáticos. La CSP se limita a `frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'`: directivas que no afectan la carga de Google Maps. `Permissions-Policy` deja `geolocation=(self)` porque "usar mi ubicación" es parte del patrón de Google Maps que el viewer imita (PRD §5.1).

**D-05. Marker con valores anómalos se descarta; estructura rota sigue fallando el poll.**
Hoy un campo faltante o un formato de fecha distinto lanza `AvlParseError` y falla el poll entero: eso se mantiene, porque indica que el formato del upstream cambió. Lo nuevo es el caso en que el formato es correcto pero el valor no (`lat` no numérico o fuera de [-90, 90], `lon` fuera de [-180, 180], fecha de calendario inexistente): se descarta ese vehículo y el resto del snapshot se publica. Alternativa descartada: fallar el poll; un solo equipo de a bordo con GPS roto dejaría sin tiempo real a toda la flota.

**D-06. Tope de 5 MiB para la respuesta del AVL y entidades XML sin procesar.**
La respuesta real pesa decenas de KB. Superar el tope cuenta como error de poll y entra en el backoff existente. Los campos que consume el bridge son numéricos o identificadores, así que desactivar el procesamiento de entidades no cambia ningún valor y elimina la superficie de expansión de entidades.

**D-07. `USER node` en la etapa de runtime.**
La imagen oficial de Node ya trae el usuario `node` (uid 1000). En el `viewer` los archivos se copian con `--chown=node:node` para que Next pueda escribir su caché bajo `.next/`. El `bridge` solo lee.

## Risks / Trade-offs

- [Un operador futuro usa identificadores con caracteres fuera del conjunto aceptado] → El conjunto cubre lo que GTFS recomienda y lo que OTP emite; ampliar la expresión es un cambio de una línea con su test.
- [El volumen `data/` montado en el `bridge` no es legible para uid 1000 en algún host] → Se monta en solo lectura desde un checkout de git (permisos 644/755). Los workflows de smoke levantan el stack completo y lo detectarían.
- [Alguien embebe el viewer en un iframe para una demo] → `frame-ancestors 'none'` lo bloquea. Si aparece el caso se abre la directiva a ese origen puntual.
- [Next cambia el comportamiento de `headers()` para rutas de API] → Cubierto por un test que lee la configuración y por el smoke, que comprueba las cabeceras sobre el contenedor real.

## Migration Plan

Despliegue normal: rebuild de ambas imágenes. Rollback: revertir el commit; no hay estado persistente ni migración de datos.
