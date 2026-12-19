## ADDED Requirements

### Requirement: The bridge SHALL treat the AVL upstream response as untrusted input

The bridge SHALL refuse an AVL response body larger than 5 MiB; such a response SHALL count as a poll error and follow the existing backoff schedule.

The bridge SHALL NOT expand XML entities when parsing the response.

A marker whose `lat` is not a finite number within `[-90, 90]`, whose `lon` is not a finite number within `[-180, 180]`, or whose `fec` and `hor` match the expected format but do not denote a real point in time SHALL be dropped. The remaining markers of the same response SHALL still be processed and the poll SHALL count as successful. Dropped markers SHALL NOT appear in either GTFS-Realtime feed.

Structural defects — a missing required field, or `fec`/`hor` not matching the expected format — SHALL keep failing the whole poll, as they do today.

#### Scenario: Oversized response is a poll error
- **WHEN** the upstream answers with a body larger than 5 MiB
- **THEN** the poll fails, the previous snapshot is kept, and the next attempt follows the backoff schedule

#### Scenario: Marker with non-numeric coordinates is dropped
- **WHEN** a response contains one marker with `lat` equal to `abc` and one well-formed marker
- **THEN** the snapshot contains only the well-formed marker and the poll counts as successful

#### Scenario: Marker with out-of-range coordinates is dropped
- **WHEN** a response contains a marker with `lat` equal to `-134.47`
- **THEN** that marker is absent from the snapshot

#### Scenario: Marker with an impossible date is dropped
- **WHEN** a response contains a marker with `fec` equal to `99/99/2026`
- **THEN** that marker is absent from the snapshot and the other markers are kept

#### Scenario: Entities are not expanded
- **WHEN** a response declares an internal entity in a `DOCTYPE` and references it inside a marker field
- **THEN** the parsed value does not contain the entity's replacement text

### Requirement: The bridge SHALL NOT advertise its framework and its container SHALL run as a non-root user

HTTP responses from the bridge SHALL NOT carry an `X-Powered-By` header. The runtime stage of the bridge `Dockerfile` SHALL declare a non-root `USER`.

#### Scenario: The framework is not advertised
- **WHEN** `GET /healthz` is called against the running bridge
- **THEN** the response carries no `X-Powered-By` header

#### Scenario: Runtime stage declares a non-root user
- **WHEN** `bridge/Dockerfile` is inspected
- **THEN** the final stage contains a `USER` instruction naming a user other than `root`, placed before `CMD`
