## 1. Feed refresh

- [x] 1.1 Rewrite `data/stops.txt` with arrival-point coordinates for the high- and medium-confidence stops that are served by at least one trip; verify the set of `stop_id` values equals the set referenced from `stop_times.txt`, and that same-named stops on opposite directions end up close to each other (median 27 m).
- [x] 1.2 Rewrite `data/trips.txt` and `data/stop_times.txt` from the processed capture dated 2026-12-18 with one stop order per pattern, least-squares monotone times and gap filling between observed neighbours; verify every trip's times increase strictly and no leg implies more than 80 km/h in a straight line.
- [x] 1.3 Model the line 4 Nuevo Hospital variant (`4-out-hospital`, `4-in-hospital`); verify hospital trips include stop 183 and base trips do not.
- [x] 1.4 Rewrite `data/shapes.txt` as street-network paths; verify no stop lies more than 100 m from the shape of a trip serving it and every shape is referenced by a trip.
- [x] 1.5 Extend `calendar.txt`, `calendar_dates.txt` and `feed_info.txt` to 2027-12-31 with the Uruguay 2027 holidays and set `feed_version` to `0.4.0`.

## 2. Derived artefacts and docs

- [x] 2.1 Regenerate `docs/stops.html` (`tooling/scripts/build_stops_html.py`) and `viewer/lib/shapes/canonical-shapes.ts` (`tooling/scripts/build_canonical_shapes.py`); verify both scripts exit cleanly and the diff only reflects the new data.
- [x] 2.2 Document the derivation rules and the pending coverage in `data/README.md`.
- [x] 2.3 Update `tooling/tests/test_reference_processed_data.py` so it checks stop membership and names, not centroid coordinates; verify `uv run --directory tooling pytest` passes.

## 3. Validator alignment

- [x] 3.1 Pin the Canonical Validator to `9.0.1` in `validate-gtfs.yml` and `release.yml`; verify the `MobilityData Canonical Validator` check passes on the pull request.
- [x] 3.2 Update the docs that name the validator version.

## 4. Verification

- [x] 4.1 Run `build_gtfs_zip.py` and `validate_gtfs.py`; the feed loads in gtfs-kit.
- [x] 4.2 Run the Canonical Validator 9.0.1 with country `uy` at 2026-12-18 and at 2027-01-10; 0 errors, 0 warnings, 1 intentional info (`unknown_column` for `original_trip_id`).
- [x] 4.3 Run `openspec validate gtfs-feed-derivation-rules --strict`; it passes.
