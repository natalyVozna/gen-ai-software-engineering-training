# Architecture: Customer Support Ticket System

Audience: technical leads. This document describes how the system is built, how requests flow through it, and which trade-offs were made. For setup see [HOWTORUN.md](HOWTORUN.md), for endpoints and payloads see [API_REFERENCE.md](API_REFERENCE.md), for tests see [TESTING_GUIDE.md](TESTING_GUIDE.md), and for the project overview see [README.md](README.md). Requirements: [TASKS.md](TASKS.md).

## 1. Overview

Two npm packages in one folder:

| Package | Location | Stack | Role |
|---|---|---|---|
| API | `homework-2/` (`src/`) | Node.js, Express 5, TypeScript, zod 4, multer, csv-parse, fast-xml-parser | REST API, import, classification, in-memory storage |
| Web client | `homework-2/client/` | React 19, Vite, TypeScript | Single-page app for support agents |

The API is a single process with no database, no external services and no environment configuration other than `PORT` (default 3000). All state lives in process memory.

## 2. High-level architecture

```mermaid
flowchart LR
  subgraph browser["Browser"]
    ui["React SPA (client/src)"]
  end
  subgraph devserver["Vite dev or preview server"]
    proxy["Proxy for /tickets"]
  end
  subgraph apiproc["API process (Node.js, Express 5)"]
    mw["express.json and requireContentType"]
    routes["routes/tickets.ts, routes/health.ts"]
    upload["routes/uploadFile.ts (multer, memory)"]
    tsvc["services/ticketService.ts"]
    isvc["services/importService.ts"]
    parsers["services/importParsers (CSV, JSON, XML)"]
    clf["services/classifier.ts (pure function)"]
    log["services/classificationLog.ts"]
    repo["repositories/ticketRepository.ts (Map)"]
    errs["errors/errorHandler.ts"]
  end
  model["src/models/ticket.ts (shared types, enums, limits)"]

  ui -->|"fetch /tickets (same origin)"| proxy
  proxy -->|"http://localhost:3000"| mw
  mw --> routes
  routes --> upload
  routes --> tsvc
  routes --> isvc
  isvc --> parsers
  isvc --> tsvc
  tsvc --> clf
  tsvc --> log
  tsvc --> repo
  routes -.->|"thrown HttpError"| errs
  model -.-> ui
  model -.-> routes
  model -.-> tsvc
```

### Layers

`routes -> services -> repositories`, wired once in `createApp()` (`src/app.ts`):

- **Composition root** (`src/app.ts`): creates one `TicketRepository`, one `ClassificationLog`, one `TicketService` and one `ImportService`, then mounts `express.json()`, the health router, the ticket router, the 404 handler and the error handler. It does not call `listen`, so every Supertest suite gets a fresh, isolated app. `src/server.ts` reads `PORT`, calls `listen` and rethrows a listen error (for example `EADDRINUSE`) so the process exits with a non-zero code.
- **Routes** (`src/routes/`): HTTP only. They check the content type, validate body and query with zod through `validate()`, call a service and choose the status code (201, 200, 204). They hold no business rules.
- **Services** (`src/services/`): all logic. `TicketService` owns create, list with filters, get, partial update, classify, delete, `resolved_at` rules and override detection. `ImportService` owns format detection, decoding, parsing, the record limit and per-record validation, and delegates each valid record to `TicketService.create`. `classifier.ts` is a pure function with no I/O. `ClassificationLog` keeps the decision journal.
- **Repository** (`src/repositories/ticketRepository.ts`): a `Map<string, Ticket>` with `save`, `findAll`, `findById` and `delete`. No logic and no validation; services always save a new object, they never mutate a stored one.
- **Models** (`src/models/`): `ticket.ts` holds the types, enum arrays and length limits; `ticketSchemas.ts` holds the zod schemas; `errorDetails.ts` turns zod issues into `{ field, message }` entries.
- **Errors** (`src/errors/`): `HttpError(status, code, message, details?)` and the central handler.

### Shared model

`src/models/ticket.ts` is imported by the API and by the client (`client/src/api.ts`, `route.ts`, `ticketForm.ts`, `ImportForm.tsx`). Enum values (`CATEGORIES`, `PRIORITIES`, `STATUSES`, `SOURCES`, `DEVICE_TYPES`), length limits (`SUBJECT_MAX_LENGTH` 200, `DESCRIPTION_MIN_LENGTH` 10, `DESCRIPTION_MAX_LENGTH` 2000) and `IMPORT_MAX_BYTES` (1 MB) are defined once. The file must stay free of imports so that Vite can bundle it; `client/vite.config.ts` allows `../src/models` in `server.fs.allow`. The zod schemas are not shared: the client has its own form validation (`client/src/ticketForm.ts`) built on the same limits, and its email pattern copies the one used by `z.email()`.

## 3. Components

| Component | File | Responsibility |
|---|---|---|
| JSON body parser | `express.json()` in `src/app.ts` | Parses `application/json` bodies; default 100 KB limit; malformed JSON becomes `INVALID_JSON`, unsupported charset or content encoding becomes 415 |
| Content-type guard | `src/routes/requireContentType.ts` | 415 when a request has a body or a `Content-Type` that is not the expected media type; a request with neither passes, so validation answers 400 |
| Validation helper | `src/routes/validate.ts` | `safeParse` with a zod schema; on failure throws 400 `VALIDATION_ERROR` with `details` |
| Upload | `src/routes/uploadFile.ts` | multer with memory storage, one file in field `file`, no other fields, 1 MB limit; maps multer and busboy errors to 413 or 400 |
| Ticket service | `src/services/ticketService.ts` | CRUD, filters (AND of `category`, `priority`, `status`), `resolved_at`, classification on create, manual override, endpoint re-classification, log calls |
| Import service | `src/services/importService.ts` | Format by extension then MIME type, UTF-8 check, empty and record-count checks, per-record validation, summary |
| Parsers | `src/services/importParsers/` | `csv.ts` (csv-parse, header row, `;` tags, `metadata_*` columns), `json.ts` (array required), `xml.ts` (DOCTYPE rejected, syntax validation, `<tickets><ticket>` shape) |
| Classifier | `src/services/classifier.ts` | Keyword rules, category score, priority level, confidence, reasoning, keywords |
| Classification log | `src/services/classificationLog.ts` | In-memory journal plus one JSON line per decision on stdout (`console.info`) |
| Error handler | `src/errors/errorHandler.ts` | Maps `HttpError` and Express 4xx errors to the error envelope; anything else is 500 |
| Client API layer | `client/src/api.ts` | Typed `fetch` wrappers; turns the error envelope into `ApiError` with field details |
| Client routing | `client/src/route.ts` | Screen in the URL hash (`#/`, `#/new`, `#/import`, `#/tickets/:id`, `#/tickets/:id/edit`), filters in the query string; no router library |
| Client data hook | `client/src/useResource.ts` | Loads with `AbortController`, keeps previous data on a failed reload, exposes `reload` |

## 4. Data flows

### 4.1 Create a ticket with `?auto_classify=true`

```mermaid
sequenceDiagram
  autonumber
  participant UI as React client
  participant Proxy as Vite proxy
  participant MW as express.json and requireJson
  participant Router as Ticket router
  participant Svc as TicketService
  participant Clf as classifier
  participant Repo as TicketRepository
  participant Log as ClassificationLog

  UI->>Proxy: POST /tickets?auto_classify=true with JSON body
  Proxy->>MW: forward to localhost port 3000
  alt malformed JSON
    MW-->>UI: 400 INVALID_JSON
  else body over 100 KB
    MW-->>UI: 413 PAYLOAD_TOO_LARGE
  else Content-Type is not application/json, or unsupported charset
    MW-->>UI: 415 UNSUPPORTED_MEDIA_TYPE
  end
  MW->>Router: parsed body
  Router->>Router: validate query with autoClassifyQuerySchema
  Router->>Router: validate body with createTicketSchema (strict, trimmed)
  alt invalid query or body
    Router-->>UI: 400 VALIDATION_ERROR with details
  end
  Router->>Svc: create(input, autoClassify true)
  Svc->>Clf: classify(subject, description)
  Clf-->>Svc: category, priority, confidence, reasoning, keywords
  Svc->>Svc: sent category or priority wins, overridden if it differs
  Svc->>Repo: save(ticket with id, timestamps, classification)
  Svc->>Log: record trigger create
  opt overridden
    Svc->>Log: record trigger override with previous values
  end
  Svc-->>Router: ticket
  Router-->>UI: 201 ticket
```

Without the flag (or with `auto_classify=false`) the classifier is not called, `classification` is `null`, and `category` and `priority` default to `other` and `medium`.

### 4.2 Bulk import with auto-classification

```mermaid
sequenceDiagram
  autonumber
  participant UI as React client
  participant Router as Ticket router
  participant Up as uploadFile multer
  participant Imp as ImportService
  participant Parser as Format parser
  participant Svc as TicketService
  participant Repo as TicketRepository

  UI->>Router: POST /tickets/import?auto_classify=true, multipart field file
  alt Content-Type is not multipart/form-data
    Router-->>UI: 415 UNSUPPORTED_MEDIA_TYPE
  end
  Router->>Up: read one file into memory
  alt file over 1 MB
    Up-->>UI: 413 PAYLOAD_TOO_LARGE
  else extra field or second file
    Up-->>UI: 400 VALIDATION_ERROR
  else broken multipart body
    Up-->>UI: 400 BAD_REQUEST
  end
  Router->>Router: validate query, require req.file
  alt invalid query or no file
    Router-->>UI: 400 VALIDATION_ERROR
  end
  Router->>Imp: import(file, autoClassify true)
  Imp->>Imp: format by extension, else by file MIME type
  alt unknown format
    Imp-->>UI: 415 UNSUPPORTED_MEDIA_TYPE
  end
  Imp->>Imp: isUtf8 check, decode, strip BOM, reject blank text
  alt not UTF-8 or empty
    Imp-->>UI: 400 INVALID_FILE, no ticket stored
  end
  Imp->>Parser: parse(text)
  Parser-->>Imp: records
  alt bad syntax, wrong shape, duplicate CSV column, XML DOCTYPE, zero or over 1000 records
    Imp-->>UI: 400 INVALID_FILE, no ticket stored
  end
  loop each record, in file order
    Imp->>Imp: createTicketSchema.safeParse(record)
    alt valid
      Imp->>Svc: create(data, autoClassify true, trigger import)
      Svc->>Repo: save(classified ticket)
    else invalid
      Imp->>Imp: push row, field, message to errors
    end
  end
  Imp-->>UI: 200 total, successful, failed, errors
```

Every file-level check runs before the first ticket is created, so a rejected file stores nothing. Record-level failures do not roll back the valid records: the import is partial-success by design, and the summary lists each failure with its 1-based `row` (CSV header not counted).

### 4.3 Manual override and re-classification

```mermaid
sequenceDiagram
  autonumber
  participant UI as React client
  participant Svc as TicketService
  participant Log as ClassificationLog

  UI->>Svc: PUT /tickets/ID with category different from the classifier
  Svc->>Svc: merge fields, keep classification values, set overridden true
  Svc->>Log: record trigger override, only if category or priority changed
  Svc-->>UI: 200 updated ticket
  UI->>UI: confirm dialog because overridden is true
  UI->>Svc: POST /tickets/ID/auto-classify
  Svc->>Svc: classify again, replace category and priority, overridden false
  Svc->>Log: record trigger endpoint with previous values
  Svc-->>UI: 200 classification
```

## 5. Error model

Every error response has one shape, produced only by `errorHandler`:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid request body", "details": [{ "field": "customer_email", "message": "Invalid email" }] } }
```

| Code | Status | Source |
|---|---|---|
| `VALIDATION_ERROR` | 400 | zod failure in body or query (`details` per field, unknown fields reported as `Unknown field`); missing file or unexpected multipart field |
| `INVALID_JSON` | 400 | body-parser `entity.parse.failed` |
| `INVALID_FILE` | 400 | import file that cannot be read as tickets |
| `BAD_REQUEST` | other 4xx | other Express or body-parser client errors (for example a broken gzip body, invalid percent-encoding) and malformed multipart |
| `NOT_FOUND` | 404 | unknown ticket id or unknown route |
| `PAYLOAD_TOO_LARGE` | 413 | JSON body over 100 KB or file over 1 MB |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | wrong `Content-Type`, charset or content encoding; unsupported file format |
| `INTERNAL_ERROR` | 500 | anything else; logged with `console.error`, response has a fixed message |

The import summary is a 200 response with its own shape: `{ total, successful, failed, errors: [{ row, field, message }] }`. The client reads `error.message` and `error.details` and shows field errors next to the matching form field.

## 6. Classification

The full keyword tables are in [README.md](README.md) (Auto-classification section) and in `src/services/classifier.ts`. Summary:

- **Input:** subject and description, lowercased, curly apostrophe normalised, whitespace runs collapsed to one space; matching by whole words with lookarounds.
- **Keywords:** each keyword is a group of variants (`crash`, `crashes`, `crashed`); a group counts once. Longer phrases claim their text first, so "steps to reproduce" is not also counted as "to reproduce".
- **Category:** a keyword scores 2 in the subject and 1 in the description. The highest total wins; ties follow the fixed order `account_access`, `billing_question`, `bug_report`, `technical_issue`, `feature_request`. No match gives `other`.
- **Priority:** the highest level with a match wins (`urgent` > `high` > `low`); no match gives `medium`. "can't access" counts for both `account_access` and `urgent`.
- **Confidence (category only):** `min(0.95, top / total * min(1, 0.4 + 0.2 * top))`, rounded to two decimals; `top` is the winning score and `total` the sum of all category scores; 0.2 when no category keyword matched.
- **Stored result:** `classification = { category, priority, confidence, reasoning, keywords, classified_at, overridden }`. It keeps the classifier's values even when the ticket's own `category` or `priority` differ.
- **Precedence:** on create and import an explicitly sent `category` or `priority` wins and sets `overridden`; the endpoint replaces both and resets `overridden`; a `PUT` with a different value sets `overridden`.
- **Log:** triggers `create`, `import`, `endpoint`, `override`; each entry has ticket id, category, priority, confidence, keywords, previous values for a change, and time.

## 7. Front-end integration

- The browser only talks to its own origin. `client/vite.config.ts` proxies `/tickets` to `http://localhost:3000`; Vite's preview server reuses the same proxy. The API sends no CORS headers and needs none. A deployment without Vite needs a reverse proxy that does the same.
- Only `/tickets` is proxied; `/health` is for operators and scripts.
- All data comes from the API; the client stores nothing except the screen (hash) and filters (query string), so reload, Back and shared links restore the view.
- Writes: create sends the full form, `PUT` sends only changed fields, import sends `FormData`. After a successful write the list reloads.
- Client-side checks mirror the server (required fields, email pattern, length limits, file extension, empty file, 1 MB) to give fast feedback; the server remains the authority.

## 8. Design decisions and trade-offs

| Decision | Why | Trade-off |
|---|---|---|
| In-memory `Map` behind a repository class | No setup, fast tests, matches the assignment scope | Data and the classification log are lost on restart; one process only; memory grows with data |
| Manual dependency wiring in `createApp()` | Fresh state per test app, no DI container | Swapping the repository means editing one function |
| Strict zod schemas, no defaults in the update schema | Rejects typos and server-managed fields; zod 4 applies `.default()` to optional fields, which would reset fields on a partial update | Clients cannot send extra fields for forward compatibility |
| `PUT` as a partial update, `metadata` replaced as a whole | Simple client edits (only changed fields) | Not strict REST `PUT` semantics |
| `?auto_classify=true` query flag for create and import | Body stays the plain ticket model; same flag for both endpoints | Flag is not part of the ticket payload |
| Keyword rules instead of ML or an LLM | Deterministic, explainable (`reasoning`, `keywords`), no external calls, testable | English only, no negation, wording outside the lists falls back to `other` |
| Explicit values win on create and import, endpoint replaces | Respects agent input; explicit request means "recompute" | Endpoint discards manual values (the client asks for confirmation) |
| Partial-success import, file checks first | Valid rows are not lost because of one bad row; broken files store nothing | No transactional "all or nothing" mode |
| Format by extension, then MIME type | Browsers send inconsistent MIME types for CSV | A mislabeled file is parsed by its extension |
| XML: reject any `DOCTYPE` instead of configuring entity handling | One check removes external and expanding entities | Legitimate documents with a DOCTYPE are rejected |
| Synchronous import and classification | Simple code; no interleaving between requests | A large import blocks the event loop for its duration |
| Shared dependency-free model file | Enum values and limits defined once for API and UI | The client duplicates validation logic, not schemas |
| Vite proxy instead of CORS | One origin, no CORS configuration | Production needs a reverse proxy |
| Hash routing, no router or form library | Fewer dependencies | Hand-written routing and unsaved-changes handling; Back does not warn about unsaved changes |
| TypeScript pinned to 6.0 | `ts-jest` and `typescript-eslint` do not support 7 yet | Upgrade blocked on tooling |

## 9. Security considerations

Verified in code and against a running API:

- **XML entities:** `parseXml` rejects any text matching `<!DOCTYPE` (case-insensitive) with 400 `INVALID_FILE` before parsing, which rules out external entities and entity expansion. The check scans the whole text, so it also fires inside comments or CDATA.
- **Size limits:** import file at most 1 MB (`IMPORT_MAX_BYTES`, multer `fileSize`, 413), one file and zero other fields per request; at most 1000 records per file and, for CSV, at most 50 columns (400 `INVALID_FILE`); a CSV header is trimmed and checked for duplicates with a set, so a header of 200,000 columns cannot block the event loop; JSON bodies at most 100 KB (body-parser default, 413).
- **Strict input:** `z.strictObject` for create, update, filters, query flag and metadata. Unknown fields and server-managed fields (`id`, timestamps, `classification`) return 400. Unknown or repeated query parameters return 400. Text fields are trimmed before length checks; email is validated with `z.email()`; enums are closed lists.
- **Content-type checks:** `POST /tickets` and `PUT /tickets/:id` require `application/json`; `POST /tickets/import` requires `multipart/form-data`; otherwise 415. Unsupported charset or content encoding is 415 from body-parser.
- **Encoding:** import files must pass `isUtf8`; otherwise 400 `INVALID_FILE`.
- **No stack traces:** unknown errors return `{ "error": { "code": "INTERNAL_ERROR", "message": "Internal server error" } }`; the stack goes to the server console only. Client errors keep their 4xx status instead of becoming 500.
- **No secrets:** the only environment variable is `PORT`; there are no keys, tokens or `.env` files, and `.env` files are git-ignored at the repository root.
- **Regex safety:** classifier patterns are built from constant keyword lists, never from user input.
- **Output:** the React client renders all ticket text as text; there is no `dangerouslySetInnerHTML`.

Not covered (acceptable for a local homework service, required for production):

- No authentication or authorisation; any caller can read, change and delete all tickets.
- No rate limiting and no request timeouts beyond Node defaults.
- The API binds to `127.0.0.1` by default (`HOST` overrides it), so it is not reachable from the network unless that is requested; there is no authentication behind `HOST=0.0.0.0`.
- No security headers; the `X-Powered-By` header is disabled.
- `multipart/form-data` is a CORS "simple" request, so a page on another origin can submit an import (it cannot read the response). Without auth this adds nothing beyond direct access, but a cookie-based auth scheme would need CSRF protection.

## 10. Performance considerations

Measured by the benchmarks in `tests/test_performance.test.ts` (Apple M2 Pro, Node 24, in-process Supertest, from `npm test`, range of 3-4 runs). The classify benchmark calls the classifier function directly; the others go through HTTP.

| Benchmark | Measured |
|---|---|
| Create 500 tickets sequentially | 235-370 ms |
| Import 1000 records, CSV | 27-31 ms |
| Import 1000 records, JSON | 13-14 ms |
| Import 1000 records, XML | 78-87 ms |
| List and filter 5000 tickets (20 requests) | 149-156 ms |
| Classify 5000 tickets of about 2000 characters | 917-960 ms |
| 200 concurrent requests (GET and PUT on one ticket) | 42-45 ms |

Design notes:

- Lookup by id is a `Map` access; list and filter is a linear scan over all tickets plus serialisation of the whole result, since there is no pagination.
- Import holds the whole file in memory (at most 1 MB) and processes records synchronously; XML is the slowest format because the text is validated and then parsed.
- The classifier runs every keyword variant as a regular expression over the text; cost grows with text length, and the 2000-character description limit bounds it.
- All service code is synchronous, so concurrent requests never interleave inside one operation; concurrent `PUT`s on one ticket are last-write-wins.
- The classification journal and the ticket map grow without bound for the life of the process.

## 11. Known limitations

- In-memory storage: tickets and the classification log are lost on restart; no persistence, no backup, single instance only.
- No authentication, authorisation or audit of who changed what.
- No pagination or sorting parameters on `GET /tickets`.
- English-only keywords; negation ("not critical") is not detected.
- The classification log has no read endpoint.
- The UI has no delete button (the API supports `DELETE /tickets/:id`).
- Import is synchronous and limited to 1 MB and 1000 records per file.

## 12. Changes for production

| Area | Change |
|---|---|
| Storage | Replace `TicketRepository` with a database-backed implementation (same interface); store the classification log in a table; add indexes on `category`, `priority`, `status` |
| Auth | Authentication (for example OIDC or session tokens) and per-role authorisation; CSRF protection if cookies are used |
| Abuse protection | Rate limiting per client, request timeouts, security headers |
| Listing | Cursor or offset pagination with a maximum page size, sorting, filtered queries in the database |
| Large imports | Accept the file, store it, process it in a background queue with progress and a result endpoint; stream parsing instead of loading the whole file |
| Classification | Versioned rule sets, multilingual keywords, an evaluation set to track accuracy; optionally an ML or LLM classifier behind the same `classify` interface |
| Operations | Structured logger instead of `console`, health and readiness checks backed by the database, graceful shutdown, CORS or a reverse proxy for the built client |
