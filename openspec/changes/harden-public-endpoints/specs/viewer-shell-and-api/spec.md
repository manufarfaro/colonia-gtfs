## ADDED Requirements

### Requirement: Route handlers SHALL reject malformed path identifiers without querying upstream services

`GET /api/lines/:lineId`, `GET /api/lines/:lineId/vehicles` and `GET /api/stops/:stopId/arrivals` SHALL validate the path identifier before issuing any request to OTP or to the bridge. A `lineId` SHALL be accepted only when it is 1 to 16 characters from `[A-Za-z0-9_-]`. A `stopId` SHALL be accepted only when it is 1 to 64 characters from `[A-Za-z0-9_.:-]`.

A rejected `lineId` SHALL produce `404 { "error": "line_not_found" }` and a rejected `stopId` SHALL produce `404 { "error": "stop_not_found" }` — the same responses already defined for identifiers that do not exist in the feed.

#### Scenario: Malformed line identifier is rejected without an OTP query
- **WHEN** `GET /api/lines/:lineId` is called with a `lineId` longer than 16 characters or containing a character outside `[A-Za-z0-9_-]`
- **THEN** the response is `404` with `{ "error": "line_not_found" }` and no request is sent to OTP

#### Scenario: Malformed line identifier is rejected on the vehicles endpoint
- **WHEN** `GET /api/lines/:lineId/vehicles` is called with a malformed `lineId`
- **THEN** the response is `404` with `{ "error": "line_not_found" }` and no request is sent to the bridge

#### Scenario: Malformed stop identifier is rejected without an OTP query
- **WHEN** `GET /api/stops/:stopId/arrivals` is called with a `stopId` longer than 64 characters or containing a character outside `[A-Za-z0-9_.:-]`
- **THEN** the response is `404` with `{ "error": "stop_not_found" }` and no request is sent to OTP

#### Scenario: Feed-scoped identifiers are accepted
- **WHEN** `GET /api/stops/1:121/arrivals` is called
- **THEN** the identifier passes validation and the handler queries OTP as before

### Requirement: The in-memory line cache SHALL hold a bounded number of entries

The cache backing `GET /api/lines/:lineId` SHALL hold at most 64 entries. When an insertion would exceed the bound, expired entries SHALL be removed first and, if the cache is still full, the oldest entry SHALL be evicted. The 60-second TTL behaviour for entries that remain in the cache SHALL be unchanged.

#### Scenario: Distinct identifiers do not grow the cache without bound
- **WHEN** more than 64 distinct well-formed `lineId` values are requested within the TTL window
- **THEN** the cache holds no more than 64 entries

#### Scenario: Expired entries are released on insertion
- **WHEN** the cache is full of entries older than the TTL and a new key is inserted
- **THEN** the expired entries are removed and the new entry is stored

### Requirement: `POST /api/plan` SHALL bound the request body size and the coordinate ranges

`POST /api/plan` SHALL reject any request whose body exceeds 8192 bytes with `413 { "error": "payload_too_large" }`. The bound SHALL hold whether or not the request declares a `Content-Length`, and the handler SHALL stop reading the body once the bound is exceeded.

The body schema SHALL additionally require `lat` within `[-90, 90]` and `lon` within `[-180, 180]` for both `from` and `to`; a value outside those ranges SHALL produce the existing `400 { "error": "invalid_request", "details": [...] }` response.

#### Scenario: Oversized declared body is rejected
- **WHEN** the client posts a body with `Content-Length` greater than 8192
- **THEN** the response is `413` with `{ "error": "payload_too_large" }` and no request is sent to OTP

#### Scenario: Oversized streamed body is rejected
- **WHEN** the client streams more than 8192 bytes without declaring a `Content-Length`
- **THEN** the response is `413` with `{ "error": "payload_too_large" }` and no request is sent to OTP

#### Scenario: Out-of-range coordinates are rejected
- **WHEN** the client posts a body with `from.lat: 91` or `to.lon: -181`
- **THEN** the response is `400` with `error: "invalid_request"` and no request is sent to OTP

### Requirement: The viewer SHALL send baseline security headers on every response

Every HTTP response served by the viewer (pages, static assets and `/api/*`) SHALL carry:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), payment=(), usb=(), geolocation=(self)`
- `Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'`

The viewer SHALL NOT send an `X-Powered-By` header.

#### Scenario: API responses carry the security headers
- **WHEN** `GET /api/healthz` is called against the running viewer
- **THEN** the response carries the five headers above with those exact values

#### Scenario: The framework is not advertised
- **WHEN** any response from the running viewer is inspected
- **THEN** it carries no `X-Powered-By` header

### Requirement: The viewer container SHALL run as a non-root user

The runtime stage of the viewer `Dockerfile` SHALL declare a non-root `USER`, and the application files SHALL be owned by that user.

#### Scenario: Runtime stage declares a non-root user
- **WHEN** `viewer/Dockerfile` is inspected
- **THEN** the final stage contains a `USER` instruction naming a user other than `root`, placed before `CMD`
