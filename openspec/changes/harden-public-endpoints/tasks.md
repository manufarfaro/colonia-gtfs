> **Implementation discipline.** Test-first, as in the previous viewer and bridge changes: each behaviour lands as a failing test, then the code that makes it pass. The viewer's 100% coverage threshold from `viewer-shell-and-api` is preserved.

## 1. Viewer — path identifiers and line cache

- [x] 1.1 Add `viewer/lib/validation/ids.ts` (`isValidLineId`, `isValidStopId`) with `ids.test.ts` covering accepted shapes (`4`, `1:121`, `sol-antigua:3`), length bounds and rejected characters; verify with `npm test -- lib/validation`.
- [x] 1.2 Bound `TtlCache` (`maxEntries` constructor argument; purge expired, then evict oldest on insert) and extend `ttl-cache.test.ts` with the two cache scenarios; verify the suite passes.
- [x] 1.3 Reject malformed `lineId` in `GET /api/lines/:lineId` and `.../vehicles`, and malformed `stopId` in `GET /api/stops/:stopId/arrivals`, before any upstream call; add route tests asserting `404` and that the axios mock was not called.

## 2. Viewer — plan body limits

- [x] 2.1 Add `viewer/lib/http/read-json.ts` (bounded body reader returning `ok` / `too_large` / `invalid_json`) with tests for declared and streamed oversize bodies; verify with `npm test -- lib/http`.
- [x] 2.2 Use the bounded reader in `POST /api/plan` and return `413 { error: "payload_too_large" }`; add route tests for both oversize scenarios.
- [x] 2.3 Add coordinate ranges to `planRequestSchema`; add a route test for out-of-range coordinates returning `400`.

## 3. Viewer — headers and container

- [x] 3.1 Declare the security headers and `poweredByHeader: false` in `next.config.ts` (header list exported from `viewer/lib/http/security-headers.ts` with a unit test pinning names and values).
- [x] 3.2 Run the viewer image as `node` (`--chown=node:node` on the runtime `COPY`s, `USER node` before `CMD`) and bump the Node base image to the latest 26.x patch; verified by the `viewer-smoke` workflow, which builds and boots the image.
- [x] 3.3 Extend `viewer-smoke.yml` to assert the five headers on `GET /api/healthz` and the absence of `X-Powered-By`.

## 4. Bridge — untrusted upstream

- [x] 4.1 Add parser specs for non-numeric coordinates, out-of-range coordinates, impossible dates and `DOCTYPE` entities; make them pass in `avl-parser.ts` (drop the marker, `processEntities: false`).
- [x] 4.2 Pass a 5 MiB `maxContentLength` on the upstream GET and add a poller spec asserting the option is sent and that an oversize error is recorded as a failed poll.
- [x] 4.3 Disable `x-powered-by` in `main.ts`; verify with an e2e-style spec against the Nest application or with `curl -sI` on the built app.
- [x] 4.4 Run the bridge image as `node` and bump the Node base image; verified by the `bridge-rt-validate` and `viewer-smoke` workflows, which build and boot the image.

## 5. Docs and verification

- [x] 5.1 Document the new error cases and headers in `viewer/README.md` and the upstream-input rules in `bridge/README.md` (Spanish, with `.en.md` mirrors if they exist).
- [x] 5.2 Run `npm run lint`, `npm test` (with coverage) and `npm run build` in `viewer/`, and `npm run lint`, `npm test`, `npm run build` in `bridge/`; all green.
- [x] 5.3 Run `openspec validate harden-public-endpoints --strict`; it passes.
