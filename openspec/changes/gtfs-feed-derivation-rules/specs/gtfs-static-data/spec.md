## MODIFIED Requirements

### Requirement: Line 5 SHALL be modeled as one route with three distinct shapes

Line 5 has three operational variants in the AVL data (`tra` values 1, 2, and 4) corresponding to different physical itineraries. `routes.txt` SHALL contain a single row for `route_id = 5`, and `shapes.txt` SHALL contain three distinct `shape_id` values associated with line 5: `5-out`, `5-in`, `5-in-direct`. `trips.txt` SHALL associate every line-5 trip with the corresponding `shape_id`.

#### Scenario: Single L5 row in routes.txt
- **WHEN** `routes.txt` is filtered to `route_short_name = "5"`
- **THEN** exactly one row is returned

#### Scenario: Three L5 shape_ids in shapes.txt
- **WHEN** distinct `shape_id` values associated with line-5 trips are collected
- **THEN** the set equals `{5-out, 5-in, 5-in-direct}`

#### Scenario: Every L5 trip references one of the three shapes
- **WHEN** trips for `route_id = 5` are inspected
- **THEN** each trip's `shape_id` is one of `{5-out, 5-in, 5-in-direct}`

### Requirement: Stops SHALL include only entries with high or medium capture confidence

`stops.txt` SHALL contain only the stops classified as `alta` or `media` confidence in the private processing output (`data/processed/stops.csv`). Low-confidence stops SHALL be excluded. Every `stop_id` referenced by `stop_times.txt` SHALL exist in `stops.txt`, and every stop in `stops.txt` SHALL be referenced by at least one row of `stop_times.txt`.

#### Scenario: Low-confidence stops are absent
- **WHEN** `stops.txt` is compared against the source `data/processed/stops.csv` and stops with `confidence = baja` are identified
- **THEN** none of those low-confidence `stop_id` values appears in `stops.txt`

#### Scenario: stop_times referential integrity holds
- **WHEN** all `stop_id` values referenced from `stop_times.txt` are collected
- **THEN** every value exists in `stops.txt`

#### Scenario: No stop is left without service
- **WHEN** the `stop_id` values of `stops.txt` are compared with those referenced from `stop_times.txt`
- **THEN** the two sets are equal

### Requirement: The static feed SHALL be validated against the MobilityData Canonical GTFS Validator in CI

A GitHub Actions workflow SHALL run the MobilityData Canonical GTFS Validator against the bundled `gtfs.zip` on every push or pull request that touches `data/**` or the validation workflow file. The validator version SHALL be pinned to the version Mobility Database uses to report on the published feed (`9.0.1` at time of writing; bumps require an explicit change), and the release workflow SHALL use the same version. The workflow SHALL fail the build on any notice with `ERROR` severity. `WARNING` and `INFO` notices SHALL be surfaced in the run's Markdown summary but SHALL NOT fail the build.

#### Scenario: Validation runs on PRs touching data
- **WHEN** a pull request modifies any file under `data/**`
- **THEN** the GTFS validation workflow runs and posts a Markdown summary to the run

#### Scenario: ERROR-severity notices fail the build
- **WHEN** the Canonical Validator emits at least one notice with severity `ERROR`
- **THEN** the workflow exits with a non-zero status code

#### Scenario: WARNING and INFO notices do not fail the build
- **WHEN** the Canonical Validator emits only notices with severity `WARNING` or `INFO`
- **THEN** the workflow exits with status code `0`, and the notices appear in the run summary

#### Scenario: Validation and release use the same validator version
- **WHEN** the validation workflow and the release workflow are inspected
- **THEN** both pin the same Canonical Validator version

## ADDED Requirements

### Requirement: Stop coordinates SHALL be the arrival point on the street the serving trips drive on

The coordinates of a stop SHALL be derived from the points where vehicles start reporting that stop — the point where those first reports concentrate when there is one, otherwise the midpoint between the last report of the previous stop and the first report of this one — placed on a street driven by the trips that serve it. They SHALL NOT be the average of every position reported for the stop. Every stop SHALL lie within 100 m of the shape of every trip that serves it. A stop for which no arrival point can be established SHALL be left out of the feed.

#### Scenario: Stops lie on their trips' shapes
- **WHEN** the distance from each stop to the shape of each trip serving it is measured
- **THEN** no distance exceeds 100 m

#### Scenario: The validator reports no stop far from its shape
- **WHEN** the bundled feed is validated with the pinned Canonical Validator
- **THEN** the report contains no `stop_too_far_from_shape` notice

### Requirement: Trips of the same pattern SHALL share one stop order with strictly increasing times

All trips of a route that share a `shape_id` SHALL list their stops in the same relative order. Within a trip, `arrival_time` SHALL increase strictly from one `stop_sequence` to the next, and no pair of consecutive stops SHALL imply a straight-line speed above 80 km/h.

A stop observed in at least half of the trips of a pattern and service SHALL be present in every trip of that pattern and service whose first and last observed stops bracket it; its time SHALL be interpolated from the neighbouring observed stops. Times SHALL NOT be extrapolated before the first or after the last observed stop of a trip.

#### Scenario: One relative order per shape
- **WHEN** two trips with the same `shape_id` both serve stops A and B
- **THEN** A precedes B in both trips or B precedes A in both trips

#### Scenario: Times increase along every trip
- **WHEN** the `stop_times.txt` rows of any trip are read in `stop_sequence` order
- **THEN** each `arrival_time` is later than the previous one

#### Scenario: No implausible leg
- **WHEN** the straight-line distance between consecutive stops of a trip is divided by the time between them
- **THEN** the result does not exceed 80 km/h

#### Scenario: The validator reports no ordering or speed notice
- **WHEN** the bundled feed is validated with the pinned Canonical Validator
- **THEN** the report contains no `stops_match_shape_out_of_order`, `fast_travel_between_consecutive_stops` or `fast_travel_between_far_stops` notice

### Requirement: Shapes SHALL follow the street network and be named by line, direction and variant

Every `shape_id` SHALL have the form `{route_id}-out` or `{route_id}-in`, optionally followed by `-{variant}` when a line has more than one itinerary in the same direction. Each shape SHALL be a path over the street network of `data/colonia.osm.pbf` through the stops of its pattern in order. A shape SHALL NOT be the raw trace of a single vehicle pass. Every shape in `shapes.txt` SHALL be referenced by at least one trip.

#### Scenario: Shape identifiers follow the convention
- **WHEN** the distinct `shape_id` values of `shapes.txt` are listed
- **THEN** each matches `{route_id}-(out|in)` with an optional `-{variant}` suffix

#### Scenario: No orphan shapes
- **WHEN** the `shape_id` values of `shapes.txt` are compared with those referenced from `trips.txt`
- **THEN** the two sets are equal

### Requirement: Line 4 SHALL model its Nuevo Hospital detour as shape variants

Line 4 trips that enter the Nuevo Hospital grounds SHALL reference `4-out-hospital` or `4-in-hospital` and SHALL include the hospital stop (`stop_id = 183`). Line 4 trips that do not enter SHALL reference `4-out` or `4-in` and SHALL NOT include that stop. A trip SHALL be modeled with the hospital variant when the vehicle entered the grounds on at least half of the captured days for that trip; the decision SHALL rest on vehicle position, not on the stop label reported by the vehicle.

#### Scenario: Hospital trips carry the hospital stop
- **WHEN** a line-4 trip references `4-out-hospital` or `4-in-hospital`
- **THEN** its `stop_times.txt` rows include `stop_id = 183`

#### Scenario: Base trips skip the hospital stop
- **WHEN** a line-4 trip references `4-out` or `4-in`
- **THEN** none of its `stop_times.txt` rows has `stop_id = 183`

#### Scenario: Four line-4 shapes
- **WHEN** distinct `shape_id` values associated with line-4 trips are collected
- **THEN** the set equals `{4-out, 4-in, 4-out-hospital, 4-in-hospital}`

### Requirement: The feed window SHALL extend beyond the release date

At the time a refresh or a release is prepared, `feed_end_date` in `feed_info.txt` and the `end_date` of every service in `calendar.txt` SHALL be more than 30 days in the future, and `feed_version` SHALL equal the version of the release that will publish the feed.

#### Scenario: The validator reports no expiration notice
- **WHEN** the bundled feed is validated with the pinned Canonical Validator using the current date
- **THEN** the report contains no `feed_expiration_date7_days` or `feed_expiration_date30_days` notice

#### Scenario: Feed version matches the release
- **WHEN** a `release/X.Y.Z` branch is merged
- **THEN** `feed_version` in the published `feed_info.txt` is `X.Y.Z`

### Requirement: `direction_id` SHALL be `0` for outbound and `1` for inbound trips

For every trip, `direction_id = 0` SHALL be assigned when the trip corresponds to `tra = 1` (outbound) in the AVL feed, and `direction_id = 1` SHALL be assigned when the trip corresponds to `tra ∈ {2, 4}` (inbound, hacia Centro).

#### Scenario: Outbound trips have direction_id = 0
- **WHEN** a trip in `trips.txt` originated from `tra = 1` in the source data
- **THEN** its `direction_id` is `0` and its `shape_id` starts with `{route_id}-out`

#### Scenario: Inbound trips have direction_id = 1
- **WHEN** a trip in `trips.txt` originated from `tra ∈ {2, 4}` in the source data
- **THEN** its `direction_id` is `1` and its `shape_id` starts with `{route_id}-in`

### Requirement: Calendar SHALL declare four service types covering every public holiday in the feed window

The feed SHALL use exactly four `service_id` values: `weekday`, `saturday`, `sunday`, `holiday`. `calendar.txt` SHALL declare the three weekly services (`weekday`, `saturday`, `sunday`). The `holiday` service SHALL be declared only through `calendar_dates.txt`: for every Uruguay public holiday between `feed_start_date` and `feed_end_date` there SHALL be one row adding `holiday` (`exception_type = 1`) and one row removing the weekly service that would otherwise run that day (`exception_type = 2`).

#### Scenario: Three weekly services in calendar.txt
- **WHEN** `calendar.txt` is inspected
- **THEN** it contains exactly three rows with `service_id` values `{weekday, saturday, sunday}`, each with at least one active day of the week

#### Scenario: Holidays are added and the weekly service removed
- **WHEN** `calendar_dates.txt` is inspected for a public holiday inside the feed window, for example `20270101`
- **THEN** it holds a row `holiday,20270101,1` and a row removing the weekly service of that weekday with `exception_type = 2`

#### Scenario: Every year of the feed window is covered
- **WHEN** the feed window spans 2026-05-13 to 2027-12-31
- **THEN** `calendar_dates.txt` carries the Uruguay public holidays of both 2026 (from the start date) and 2027

## REMOVED Requirements

### Requirement: `direction_id` SHALL be derived deterministically from the operator's `tra`

**Reason**: The requirement stated the opposite mapping (`direction_id = 1` for `tra = 1`) from the one the feed and the bridge have used since the first release.

**Migration**: Replaced by "`direction_id` SHALL be `0` for outbound and `1` for inbound trips". No data changes: published `direction_id` values stay as they are.

### Requirement: Calendar SHALL declare four service types covering Uruguay 2026 holidays

**Reason**: It required a `holiday` row in `calendar.txt`, which has no active day of the week and makes the Canonical Validator emit `service_has_no_active_day_of_the_week`, and it named a single year.

**Migration**: Replaced by "Calendar SHALL declare four service types covering every public holiday in the feed window". Consumers see the same four `service_id` values; `holiday` is resolved through `calendar_dates.txt`.
