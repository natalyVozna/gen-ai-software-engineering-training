# Homework 2: Intelligent Customer Support System

> **Student Name**: Natalia Nesterchuk
> **Date Submitted**: 2026-11-30
> **AI Tools Used**: Claude Code

---

## Project Overview

A customer support ticket system: multi-format ticket import, automatic classification and a web front-end. See [TASKS.md](TASKS.md) for the requirements. Work in progress.

**Stack:** Node.js, Express and TypeScript with in-memory storage; React, Vite and TypeScript; Jest and Supertest; ESLint and Prettier.

**Why this stack:** one language (TypeScript) for the backend and the front-end; React and Vite are already familiar; Express is simple and allowed by `TASKS.md`.

---

## Getting Started (draft)

Requires Node.js `^20.19.0 || ^22.13.0 || >=24`. Run all commands from `homework-2/`.

```bash
npm install
npm run dev            # API with reload on http://localhost:3000 (PORT overrides the port)
curl -i localhost:3000/health
```

| Script | Purpose |
|---|---|
| `npm run dev` | Start the API with `tsx watch` |
| `npm run build` / `npm start` | Compile to `dist/` and run the compiled API |
| `npm test` | Run the Jest test suite |
| `npm run test:coverage` | Run tests with coverage (fails below 85%) |
| `npm run typecheck` | Type-check `src/` and `tests/` |
| `npm run lint` / `npm run format` | ESLint / Prettier |

---

## API (draft)

| Method and path | Success | Errors |
|---|---|---|
| `GET /health` | 200 | |
| `POST /tickets` | 201, the new ticket | 400, 415 |
| `GET /tickets` | 200, array of tickets | 400 |
| `GET /tickets/:id` | 200, the ticket | 404 |
| `PUT /tickets/:id` | 200, the updated ticket | 400, 404, 415 |
| `DELETE /tickets/:id` | 204 | 404 |

```bash
curl -i -H 'Content-Type: application/json' localhost:3000/tickets -d '{
  "customer_id": "CUST-001",
  "customer_email": "jane.doe@example.com",
  "customer_name": "Jane Doe",
  "subject": "Cannot log in",
  "description": "The login page rejects my password since this morning."
}'
curl -i 'localhost:3000/tickets?category=other&priority=medium&status=new'
```

- **Filters:** `category`, `priority` and `status`, combined with AND. An unknown query parameter, an invalid value or a repeated parameter returns 400.
- **`PUT` is a partial update:** only the fields in the body change, `metadata` is replaced as a whole, and an empty object returns 400.
- **Strict input:** unknown fields and server-managed fields (`id`, `created_at`, `updated_at`, `resolved_at`, `classification`) return 400. Text fields are trimmed before validation.
- **Content type:** `POST` and `PUT` accept `application/json` only; another content type returns 415, and a request without a body returns 400.
- **`resolved_at`:** set when a ticket is created as or moved to `resolved` or `closed`; kept when a resolved ticket is closed or edited; cleared when the ticket is reopened.

---

## Architecture (draft)

### Project structure

```
homework-2/
├── src/
│   ├── app.ts            # createApp(): Express app without listen (used by Supertest)
│   ├── server.ts         # reads PORT (default 3000) and starts the server
│   ├── routes/           # HTTP layer: routing and input validation
│   ├── services/         # business logic (tickets, import, classification)
│   ├── repositories/     # in-memory storage
│   ├── models/           # ticket types, enum values and zod schemas
│   └── errors/           # HttpError, 404 handler, error handler
├── tests/                # Jest + Supertest suites; tests/helpers/ and tests/fixtures/
├── client/               # React + Vite front-end (own package.json)
├── demo/                 # runnable demo scripts
├── docs/                 # memory setup, screenshots
└── memory/               # Claude Code auto memory
```

Layers: routes → services → repositories. Routes validate input and translate HTTP; services hold the logic; repositories only store data. Errors are thrown as `HttpError` and handled in one place.

### Ticket model

Fields as in `TASKS.md`, plus a `classification` object (or `null` until the ticket is classified):

```ts
classification: {
  category, priority,
  confidence: number,      // 0–1
  reasoning: string,
  keywords: string[],
  classified_at: string,
  overridden: boolean      // true after a manual change of category or priority
} | null
```

Required on create: `customer_id`, `customer_email`, `customer_name`, `subject`, `description`. Optional with defaults: `category` (`other` or the classifier result), `priority` (`medium`), `status` (`new`), `tags` (`[]`), `assigned_to` (`null`), `metadata` (each field optional, enums validated). The server sets `id`, `created_at`, `updated_at` and `resolved_at`.

### Error format

Every 4xx and 5xx response has the same shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request body",
    "details": [{ "field": "customer_email", "message": "Invalid email" }]
  }
}
```

| Code | Status | When |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Invalid fields (`details` lists them) |
| `INVALID_JSON` | 400 | Malformed JSON body |
| `INVALID_FILE` | 400 | Import file cannot be parsed |
| `BAD_REQUEST` | 4xx | Other client errors, such as a broken gzip body or invalid percent-encoding in the URL |
| `NOT_FOUND` | 404 | Unknown ticket or route |
| `PAYLOAD_TOO_LARGE` | 413 | Body or file over the size limit |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | Unsupported content type, charset, content encoding or file type |
| `INTERNAL_ERROR` | 500 | Unexpected error; no stack trace in the response, logged to the console |

The bulk import summary is a success response with its own shape: `{ total, successful, failed, errors: [{ row, field, message }] }`.

### Decisions

- **Auto-classification flag:** query parameter `?auto_classify=true`, the same for `POST /tickets` and `POST /tickets/import`; the body stays the plain ticket model.
- **Classification log:** in-memory journal plus a structured console log.
- **CSV format:** `tags` separated by `;`; metadata as `metadata_source`, `metadata_browser`, `metadata_device_type` columns.
- **Sample data:** in `tests/fixtures/`.
- **Coverage:** measured for the backend only.
- **Fifth integration test:** create with `?auto_classify=true` → manual override with `PUT` (`classification.overridden = true`) → `DELETE` → `GET` returns 404.
- **TypeScript 6.0, not 7:** `ts-jest` and `typescript-eslint` do not support TypeScript 7 yet.

---

## AI Workflow Log

### Step 1 — Auto memory and CLAUDE.md

- **Model / effort / mode:** Claude Sonnet 5.5, low effort, Manual mode; plan first, changes after approval
- **Prompt:** "Read homework-2/docs/PLAN.md. Do step 1. Give a short plan first and wait for my OK."
- **AI proposal → my decision:** point auto memory to `homework-2/memory/` and add `homework-2/CLAUDE.md` with code style rules; approved, with my reasons for the stack.
- **What AI got wrong / what I corrected:** AI wrote my GitHub username instead of my full name; corrected.
- **Verification:** settings file parses as JSON; no absolute paths or email in `CLAUDE.md` and `README.md`; `claude-md-improver` audit of `homework-2/CLAUDE.md`. Checked by me in new sessions: auto memory is enabled, the stack fact was saved to `homework-2/memory/` and recalled in a new session. Memory files scanned: no secrets, personal data or machine-local paths.

### Step 2 — claude-mem plugin

- **Model / effort / mode:** Claude Sonnet 5.5, low effort; plan first, changes after approval
- **Prompt:** "Read homework-2/docs/PLAN.md. Do step 2: I have already run the install commands. Run the checks from the plan and show the real output; for the isolation check, tell me what to do. Create homework-2/docs/memory-setup.md."
- **AI proposal → my decision:** run read-only checks, write `docs/memory-setup.md` and add this log entry; approved with one correction.
- **What AI got wrong / what I corrected:** AI's plan said `README.md` was still the HW1 template. It had already been replaced with the HW2 skeleton in step 1 (commit c1ee40d); I corrected the plan so that only this log entry was added.
- **Verification:** `claude plugin list` shows `claude-mem@thedotmack` with `Scope: local`; the plugin is enabled in local settings and not mentioned in user settings; the viewer returns HTTP 200 and opens in the browser; `telemetry.json` is absent and `CLAUDE_MEM_TELEMETRY=0` is set. I ran the install commands myself. Isolation check: I ran a session with one prompt in an empty repository outside this one; a recount showed no claude-mem records for it. Details: [docs/memory-setup.md](docs/memory-setup.md).

### Step 3 — Architecture and project skeleton

- **Model / effort / mode:** Claude Opus 5.5, high effort, Plan mode, new session; plan first, changes after approval
- **Prompt:** "Read homework-2/docs/PLAN.md. Do step 3. Plan first and wait for my OK."
- **AI proposal → my decision:** layers routes → services → repositories, a `classification` object on the ticket, one error format, the `?auto_classify=true` flag, the dependency list and an Express 5 skeleton with `GET /health`; approved after two rounds of corrections.
- **What AI got wrong / what I corrected:** AI found that TypeScript 7 breaks `ts-jest` and `typescript-eslint`, so TypeScript is pinned to 6.0. I corrected the plan:
  - set `engines.node` to the range that ESLint 10 requires;
  - map malformed JSON to 400, an oversized body to 413 and other body-parser 4xx errors to their own status, not 500;
  - set `types`, `rootDir` and `isolatedModules` explicitly because TypeScript 6.0 changed its defaults;
  - exclude Markdown, memory, fixtures and `client/` from Prettier;
  - add CommonJS globals for `jest.config.js` in ESLint;
  - test every error-handler branch now so that the 85% threshold passes;
  - add commands and structure to `CLAUDE.md`;
  - write memory entries in English.
- **Verification:**
  - `npm run typecheck`, `npm run lint` and `prettier --check` are clean.
  - `npm test`: 7 tests pass. Coverage: statements 97.91%, branches 94.44%, functions 100%, lines 100%.
  - `npm run build` produces `dist/server.js`, and `npm start` answers `/health`.
  - `npm run dev` with curl: `/health` → 200, unknown route → 404 `NOT_FOUND`, malformed JSON → 400 `INVALID_JSON`, 200 KB body → 413 `PAYLOAD_TOO_LARGE`.
  - `npm audit` reports 18 moderate issues in Jest's dev-only dependencies; the suggested fix downgrades Jest, so it was not applied.

### Step 4 — Tickets CRUD, filters and validation

- **Model / effort / mode:** Claude Sonnet 5.5, medium effort, new session; plan first, changes after approval
- **Prompt:** "Read homework-2/docs/PLAN.md, homework-2/CLAUDE.md and Task 1 in TASKS.md. We are doing step 4. Give a short plan first and make no changes until my OK."
- **AI proposal → my decision:** zod schemas, a repository, a service and a router for the five CRUD endpoints; partial `PUT`, rejection of unknown fields and query parameters, and `resolved_at` rules. I approved the `zod` dependency and all four behaviour decisions, with two additions.
- **What AI got wrong / what I corrected:**
  - The plan did not address zod 4 applying `.default()` to optional fields. I required the update schema not to be derived from the create schema with defaults, so that a partial `PUT` cannot reset `status`, `priority`, `category` or `tags`, plus tests for it.
  - The plan did not define the content type behaviour. I required 415 for a non-JSON `Content-Type`, 400 for a missing body and no 500.
  - During verification, a broken gzip body and invalid percent-encoding in `/tickets/:id` returned 500. AI changed the error handler to keep the 4xx status and added tests.
  - A script that was meant to append the API tests changed nothing and reported no error. AI noticed the low test count and added the tests again.
- **Verification:**
  - `npm run typecheck`, `npm run lint`, `prettier --check` and `npm run build` are clean.
  - `npm run test:coverage`: 43 tests pass. Coverage: statements 99.26%, branches 97.91%, functions 100%, lines 100%.
  - `npm run dev` with curl: create → 201; invalid email, 201-character subject, `PUT {}`, missing body and unknown query parameter → 400; non-JSON content type → 415; unknown ticket → 404; combined filter and `PUT` → 200; `DELETE` → 204, then `GET` → 404.
