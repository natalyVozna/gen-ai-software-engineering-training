---
name: hw2-architecture
description: "HW2 backend folder structure, error response format and run commands (decided in step 3)"
metadata:
  node_type: memory
  type: project
  originSessionId: f2385755-9442-4cd5-ba66-9cbc00cb2f15
  modified: 2026-11-30T12:15:03.624Z
---

HW2 backend is an npm package in `homework-2/`.

**Layers and folders:**
- `src/routes/` → `src/services/` → `src/repositories/` (in-memory).
- `src/app.ts` exports `createApp()` without `listen`, for Supertest; `src/server.ts` starts the server on `PORT`, default 3000.
- `src/models/ticket.ts` holds the types and enum arrays, plus a nullable `classification` object (`overridden` flag for manual changes).
- `src/errors/` holds `HttpError` and the error handler.
- Tests are `tests/test_<name>.test.ts`; fixtures go in `tests/fixtures/`.

**Error format:** `{ "error": { "code", "message", "details?": [{ field, message }] } }`.
- Codes: `VALIDATION_ERROR`, `INVALID_JSON` and `INVALID_FILE` (400), `BAD_REQUEST` (other client 4xx from Express or the body parser), `NOT_FOUND` (404), `PAYLOAD_TOO_LARGE` (413), `UNSUPPORTED_MEDIA_TYPE` (415), `INTERNAL_ERROR` (500, no stack in the response).
- The import summary is a separate success shape: `{ total, successful, failed, errors: [{ row, field, message }] }`.
- The auto-classify flag is `?auto_classify=true` on create and import.

**Commands:** `npm run dev | build | start | test | test:coverage | typecheck | lint | format`. Coverage threshold is 85.

**Why:** these were fixed in step 3 so that later steps (CRUD, import, classification, tests) share one structure and one error shape.

**How to apply:** add new code into these layers, and throw `HttpError` instead of writing ad-hoc error JSON. TypeScript stays on 6.0 because ts-jest and typescript-eslint do not support 7. Related: [[hw2-stack-rationale]].

**Port already in use:** Express 5 passes the `listen` error to the callback. `src/server.ts` throws it, so the process exits with a non-zero code and never prints "listening". `tests/test_ticket_api.test.ts` covers this with a child process on a busy port.

**After the review (step 10):** the API binds to `127.0.0.1` (`HOST` overrides it) and does not send `X-Powered-By`. CSV import rejects more than 50 columns, trims header names and checks duplicates with a `Set` (the old `indexOf` check was quadratic). Known and left: `overridden` never resets to false after a `PUT`, DOCTYPE inside CDATA is rejected, JSON/XML error reports are not capped.
