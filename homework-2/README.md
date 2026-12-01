# Homework 2: Intelligent Customer Support System

> **Student Name**: Natalia Nesterchuk
> **Date Submitted**: 2026-12-01
> **AI Tools Used**: Claude Code with Claude Sonnet 5.5, Claude Opus 5.5 and Claude Haiku 5.5; the claude-mem plugin; Claude Code auto memory; the skills `frontend-design`, `web-design-guidelines` and `claude-md-management`

---

## Project Overview

A customer support ticket system: an API that imports tickets in several formats, classifies them automatically, and a web front-end for support agents. The requirements are in [TASKS.md](TASKS.md).

**Features**

- **Bulk import** of CSV, JSON and XML files (up to 1 MB and 1000 records) with per-record validation and a summary of the failed records.
- **Validation:** one zod schema for the API, the import and the front-end; every error has the same JSON shape.
- **Tickets CRUD** with filters by category, priority and status (`POST`, `GET`, `PUT`, `DELETE`).
- **Auto-classification** by keyword rules: category, priority, confidence, reasoning and found keywords; a manual override is detected, and every decision is logged.
- **Web front-end** (React + Vite): list, filters, create and edit, details, import and classification.

**Stack:** Node.js, Express 5 and TypeScript with in-memory storage; React, Vite and TypeScript; Jest and Supertest; ESLint and Prettier.

**Why this stack:** one language (TypeScript) for the backend and the front-end; React and Vite are already familiar; Express is simple and allowed by `TASKS.md`.

---

## Architecture

```mermaid
flowchart LR
    Browser["Browser: React UI (Vite, port 5173)"]
    Client["curl / demo.sh / Supertest"]
    subgraph API ["Express API (port 3000)"]
        Routes["routes: HTTP and input validation"]
        Services["services: tickets, import, classifier"]
        Repo["repositories: in-memory storage"]
        Errors["errors: HttpError and error handler"]
    end
    Parsers["importParsers: CSV, JSON, XML"]
    Log["classification log (in memory)"]

    Browser -->|"/tickets (Vite proxy)"| Routes
    Client --> Routes
    Routes --> Services
    Services --> Repo
    Services --> Parsers
    Services --> Log
    Routes -.-> Errors
```

Layers: routes → services → repositories. Routes validate input and translate HTTP; services hold the logic; repositories only store data. Errors are thrown as `HttpError` and handled in one place. The full description and decisions are in [ARCHITECTURE.md](ARCHITECTURE.md).

---

## Installation and Setup

Requires Node.js `^20.19.0 || ^22.13.0 || >=24`. The API and the front-end are two npm packages. The full guide is in [HOWTORUN.md](HOWTORUN.md).

```bash
cd homework-2
npm install
npm run dev            # API on http://localhost:3000 (PORT overrides the port)
curl -i localhost:3000/health
```

In a second terminal, start the UI (the API must be running):

```bash
cd homework-2/client
npm install
npm run dev            # UI on http://localhost:5173
```

| Script (from `homework-2/`) | Purpose |
|---|---|
| `npm run dev` | Start the API with `tsx watch` |
| `npm run build` / `npm start` | Compile to `dist/` and run the compiled API |
| `npm test` | Run the Jest test suite |
| `npm run test:coverage` | Run tests with coverage (fails below 85%) |
| `npm run typecheck` | Type-check `src/` and `tests/` |
| `npm run lint` / `npm run format` | ESLint / Prettier |

### Demo

With the API running:

```bash
./demo/demo.sh
```

The script creates a ticket, imports the sample CSV with auto-classification, classifies and filters tickets, and prints each response. `BASE_URL=http://localhost:3100 ./demo/demo.sh` targets another API address.

### Tests

```bash
npm test                 # all suites
npm run test:coverage    # with the coverage report
```

Result of the final run: **8 suites, 56 tests, all passing**.

| File | Tests |
|---|---|
| `tests/test_ticket_api.test.ts` | 11 |
| `tests/test_ticket_model.test.ts` | 9 |
| `tests/test_import_csv.test.ts` | 6 |
| `tests/test_import_json.test.ts` | 5 |
| `tests/test_import_xml.test.ts` | 5 |
| `tests/test_categorization.test.ts` | 10 |
| `tests/test_integration.test.ts` | 5 |
| `tests/test_performance.test.ts` | 5 |

Coverage (backend only, threshold 85%): statements 98.37%, branches 93.68%, functions 100%, lines 99.49%. The client has no automated tests; it was checked in a browser (see the AI Workflow Log). More in [TESTING_GUIDE.md](TESTING_GUIDE.md).

**Sample data** is in `tests/fixtures/`: `sample_tickets.csv` (50 tickets), `sample_tickets.json` (20), `sample_tickets.xml` (30), and for each format `invalid_syntax.*`, `invalid_fields.*` and `empty.*` for the error cases.

---

## API

| Method and path | Success | Errors |
|---|---|---|
| `GET /health` | 200 | |
| `POST /tickets` | 201, the new ticket | 400, 413, 415 |
| `POST /tickets/import` | 200, import summary | 400, 413, 415 |
| `GET /tickets` | 200, array of tickets | 400 |
| `POST /tickets/:id/auto-classify` | 200, the classification | 404 |
| `GET /tickets/:id` | 200, the ticket | 404 |
| `PUT /tickets/:id` | 200, the updated ticket | 400, 404, 413, 415 |
| `DELETE /tickets/:id` | 204 | 404 |

All fields, request and response examples, and the error codes are in [API_REFERENCE.md](API_REFERENCE.md). Key rules:

- **Filters:** `category`, `priority` and `status`, combined with AND; an unknown or repeated parameter returns 400.
- **`PUT` is a partial update;** unknown fields and server-managed fields (`id`, `created_at`, `updated_at`, `resolved_at`, `classification`) return 400.
- **Content type:** `POST` and `PUT` accept `application/json` only (415 otherwise); import takes `multipart/form-data` with the file in the `file` field.
- **Import limits:** 1 MB, 1000 records and, for CSV, 50 columns; CSV column names are trimmed; a broken file returns 400 `INVALID_FILE` and creates nothing; valid records in a partly invalid file are created.
- **`auto_classify`:** add `?auto_classify=true` to `POST /tickets` or `POST /tickets/import`. A `category` or `priority` that is sent is kept; if it differs from the result, the ticket is marked `overridden`.
- **Override:** a `PUT` that sets `category` or `priority` to a value other than the classifier's marks the classification `overridden`. `POST /tickets/:id/auto-classify` replaces both values, including manual ones, and resets `overridden`.
- **Log:** each classification and override is kept in memory and printed as one JSON line (ticket id, trigger, category, priority, confidence, keywords, previous values, time).

```bash
curl -i -H 'Content-Type: application/json' 'localhost:3000/tickets?auto_classify=true' -d '{
  "customer_id": "CUST-001",
  "customer_email": "jane.doe@example.com",
  "customer_name": "Jane Doe",
  "subject": "Cannot log in",
  "description": "Critical: the login page rejects my password."
}'
```

The `classification` object of the created ticket:

```json
{
  "category": "account_access",
  "priority": "urgent",
  "confidence": 0.95,
  "reasoning": "Category account_access: matched \"login\", \"password\" (score 3). Priority urgent: matched \"critical\".",
  "keywords": ["login", "critical", "password"],
  "classified_at": "2026-12-01T19:41:06.563Z",
  "overridden": false
}
```

### Classification rules

The classifier reads the subject and description, case-insensitively and by whole words; line breaks and repeated spaces count as one space. Variants of a keyword (`crash`, `crashed`; `login`, `log in`) count once, and a fragment of text counts once: the longer phrase wins.

| Category | Keywords |
|---|---|
| `account_access` | login, sign in, password, 2fa / two-factor, locked out, verification code, can't access / cannot access |
| `billing_question` | payment, invoice, refund, charged, billing, subscription, receipt, credit card |
| `bug_report` | bug, defect, steps to reproduce, to reproduce, reproducible, expected result, actual result, regression |
| `technical_issue` | error, crash, not working / doesn't work, timeout / timed out, fail, broken, freeze |
| `feature_request` | feature, enhancement, suggestion / suggest, would be nice, please add, add support |

| Priority | Keywords |
|---|---|
| `urgent` | can't access / cannot access, critical, production down, security |
| `high` | important, blocking / blocker, asap |
| `low` | minor, cosmetic, suggestion |
| `medium` | none of the above |

- **Category:** a keyword scores 2 in the subject and 1 in the description. The highest total wins; a tie is broken by the order of the table above. Without keywords the category is `other`.
- **Priority:** the highest level found wins.
- **Confidence** (of the category): `min(0.95, top / total × min(1, 0.4 + 0.2 × top))`, rounded to two decimals, where `top` is the winning score and `total` the sum of all scores; 0.2 without keywords.
- **Limitations:** English keywords only; negation ("not critical") is not detected; wording outside the lists gives `other` (on the 50 CSV sample tickets the classifier agrees with the category in the file for 36); a `PUT` that restores the classifier's values is not logged, and `overridden` stays `true`; the log has no endpoint and is lost on restart.

---

## Web front-end

A React single-page app for support agents. All ticket data comes from the API.

| Feature | Where |
|---|---|
| List and filters by category, priority and status | Start screen; the filters are kept in the address bar |
| Create and edit with client-side validation | **New ticket**; **Edit ticket** on a ticket |
| Details, classification and metadata | Select a ticket |
| Bulk import of CSV, JSON and XML | **Import**; shows totals and the failed records |
| Auto-classification | **Auto-classify** on a ticket (category, priority, confidence, reasoning, keywords); a checkbox on create and import |
| Success and error feedback | A message at the bottom for success; errors next to the field or action, with **Try again** for failed loads |

- **API connection:** Vite proxies `/tickets` to `http://localhost:3000` in `dev` and `preview`, so the browser sees one origin and the API needs no CORS setup. If the API runs on another port, change `client/vite.config.ts`.
- **Screens:** the URL hash holds the screen (`#/`, `#/new`, `#/import`, `#/tickets/:id`, `#/tickets/:id/edit`), so reload and Back work without a router library.
- **Validation:** the rules and messages follow the API schema; enum values and length limits come from the shared `src/models/ticket.ts`.
- **Layout:** two panes from 900 px; below that, the list and the ticket are separate screens.
- **Client scripts** (from `homework-2/client/`): `npm run dev`, `npm run build`, `npm run preview` (http://localhost:4173), `npm run typecheck`, `npm run lint`, `npx prettier --check .`.

---

## Project Structure

```
homework-2/
├── src/
│   ├── app.ts            # createApp(): Express app without listen (used by Supertest)
│   ├── server.ts         # reads PORT (default 3000) and starts the server
│   ├── routes/           # HTTP layer: routing and input validation
│   ├── services/         # tickets, import (importParsers/ for CSV, JSON, XML), classifier, classification log
│   ├── repositories/     # in-memory storage
│   ├── models/           # ticket types, enum values and zod schemas
│   └── errors/           # HttpError, 404 handler, error handler
├── tests/                # 8 Jest + Supertest suites; helpers/ and fixtures/ (sample data)
├── client/               # React + Vite front-end (own package.json)
│   └── src/              # api.ts, route.ts, ticketForm.ts, components/
├── demo/demo.sh          # runnable demo against a running API
├── docs/                 # memory setup, screenshots/
├── memory/               # Claude Code auto memory (MEMORY.md and 7 entries)
├── ARCHITECTURE.md  API_REFERENCE.md  TESTING_GUIDE.md  HOWTORUN.md
└── TASKS.md  CLAUDE.md
```

---

## Documentation

The documents were written by subagents with different models. The model is the alias passed to the subagent that wrote the file; the effort is as given to it.

| Document | Audience | Model | Effort |
|---|---|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Architects | Claude Opus 5.5 | high |
| [API_REFERENCE.md](API_REFERENCE.md) | API consumers | Claude Sonnet 5.5 | medium |
| [README.md](README.md) | Developers | Claude Sonnet 5.5 | medium |
| [TESTING_GUIDE.md](TESTING_GUIDE.md) | QA engineers | Claude Haiku 5.5 | high |
| [HOWTORUN.md](HOWTORUN.md) | Anyone who runs the project | Claude Haiku 5.5 | medium |

All five were written in one autonomous session by subagents; then the main session ran every command and cURL example and corrected the documents.

---

## Memory Plugin (Task 7)

**What was installed**

- **claude-mem** (`claude-mem@thedotmack`), scope `local`: it works in this repository only.
- **Claude Code auto memory**, pointed to `homework-2/memory/`: a `MEMORY.md` index and 7 entries (stack, architecture, ticket API, import, classification, front-end, testing).

**What is stored**

- Auto memory keeps short, durable facts (decisions, constraints, pitfalls and how to verify), written in English and checked for secrets, personal data and machine-local paths.
- claude-mem keeps prompts, tool calls, generated observations and session summaries in a local database; it is used to ask about the history of the work.

**Evidence** is in the [Screenshots](#screenshots) section: the memory settings, the entries and their viewer, recall in new sessions with sources, and the claude-mem viewer.

**How to reproduce:** [docs/memory-setup.md](docs/memory-setup.md) has the install commands, the isolation and telemetry checks and the results.

**Committed:** the memory files in `homework-2/memory/` and `docs/memory-setup.md`. **Not committed:** the claude-mem database and index (`~/.claude-mem/`, outside the repository; it can contain file contents and command output) and the local settings.

---

## Screenshots

### AI interaction

![The plan proposed by the AI before the changes](docs/screenshots/ai_plan.png)
*The prompt that asked Claude Opus 5.5 (high effort, Plan mode) for the HW2 plan.*

![A correction of the AI's proposal](docs/screenshots/ai_correction.png)
*The plan for step 2 and my correction of it: README.md was already the HW2 skeleton, not the HW1 template.*

### Application

![The ticket list and a ticket](docs/screenshots/ui.png)
*The web front-end with 100 imported sample tickets: list, filters, and a ticket with its classification, keywords and customer.*

![The front-end at phone width](docs/screenshots/ui_mobile.png)
*The front-end at phone width: the filters and the ticket list.*

![Import errors in the UI](docs/screenshots/ui_import_errors.png)
*Import of `invalid_fields.csv`: 7 records, 1 imported, 6 failed, with the problem of each record.*

### Memory

![Built-in memory settings](docs/screenshots/memory_builtin.png)
*The auto memory files in `homework-2/memory/`: the `MEMORY.md` index and the first entry, `hw2-stack-rationale.md`.*

![Active memory](docs/screenshots/memory_active.png)
*`claude plugin list`: `claude-mem@thedotmack` with `Scope: local`, status enabled.*

![claude-mem enabled](docs/screenshots/memory_enabled.png)
*The `/memory` dialog: auto-memory is on and lists `MEMORY.md` and `hw2-stack-rationale.md`.*

![Memory entries](docs/screenshots/memory_entries.png)
*The file tree of `homework-2/memory/` with the `MEMORY.md` index and six entries (a seventh, `hw2-testing.md`, and an eighth, `hw2-docs.md`, were added later).*

![Memory entries in the viewer](docs/screenshots/memory_entries_viewer.png)
*The claude-mem viewer, "Memory timeline": prompts, discoveries and summaries recorded for this repository (228 memories loaded).*

![Recall from memory](docs/screenshots/memory_recall.png)
*A new session answers "what did we do in step 2" from claude-mem only, with entry numbers and times, without reading project files.*

![Recall from built-in memory](docs/screenshots/memory_recall_builtin.png)
*A new session answers "why this stack" from the auto memory file `hw2-stack-rationale.md`, without reading other project files.*

![Recall with sources](docs/screenshots/memory_recall_sources.png)
*A new session answers about the stack, endpoints and import history with a source (auto memory or claude-mem) for each fact.*

![claude-mem viewer](docs/screenshots/claude_mem_viewer.png)
*The claude-mem viewer with the memories recorded for this repository.*

`test_coverage.png` and `app_running.png` are not in the folder yet. The real coverage output is in the [Tests](#tests) section above, and the running application is shown in the Application screenshots.

---

## Challenges and Solutions

- **Express 5 `listen` error:** the error (for example `EADDRINUSE`) is passed to the callback, and the server still printed "listening". The callback now throws the error; a test starts the server on a busy port and checks the exit code.
- **zod 4 defaults broke the partial `PUT`:** `.default()` was applied to optional fields, so an update could reset `status`, `priority`, `category` or `tags`. The update schema is not derived from the create schema, and tests cover it.
- **`fast-xml-validator` `ValidationError` is not exported:** the types declare it, but `instanceof` threw and broken XML returned 500. The error is recognised without `instanceof`.
- **`TextDecoder` error and `instanceof` under Jest:** `instanceof TypeError` did not match, so a file that was not UTF-8 returned 500; replaced with an `isUtf8` check.
- **Whitespace in multi-word keywords:** `production\ndown` was not found. The text is normalised (whitespace collapsed) before matching, with a test.
- **1000-record limit:** a 900 KB JSON file with 300,000 empty records produced a response of about 150 MB; import is now limited to 1000 records.
- **React 17 types from outside the repository:** the type check of the shared model picked them up; fixed in `client/tsconfig.json` and checked in an isolated copy of the client.
- **Client error hidden by an empty server error:** after a field was edited, an empty server-error entry hid its client-side error. A browser check found it.
- **`python3` exit code 137:** edit scripts in Python changed nothing and printed nothing, three times. The type check, `git status` and a low test count revealed it; the edits were applied with Node.
- **TypeScript 7:** `ts-jest` and `typescript-eslint` do not support it, so TypeScript is pinned to 6.0.

---

## Known Limitations and Not Verified

- **Not checked:** Safari on desktop and iOS, a real touch device and a screen reader. The front-end was checked in headless Google Chrome only; add "check in Safari" to the QA list.
- Storage is in memory: all tickets and the classification log are lost on restart.
- There is no authentication.
- There is no pagination: `GET /tickets` returns all tickets.
- The UI has no delete button (the API has `DELETE /tickets/:id`).
- Classification keywords are English only.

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

### Step 5 — Bulk import (code and sample data)

- **Model / effort / mode:** Claude Sonnet 5.5, high effort; plan first, changes after approval
- **Prompt:** (translated from Ukrainian) "Read homework-2/docs/PLAN.md, homework-2/CLAUDE.md and the import part of Task 1 in TASKS.md. We are doing step 5, import only; I will generate the sample data in a separate session. Give a short plan and the list of dependencies first, and make no changes until my OK."
- **AI proposal → my decision:** `POST /tickets/import` with `multer`, one parser per format, per-record validation with the create schema, 200 with a summary, 400 `INVALID_FILE` for a broken file, a 1 MB limit and no `DOCTYPE` in XML. I approved the plan and five packages (`multer`, `@types/multer`, `csv-parse`, `fast-xml-parser`, `fast-xml-validator`), and added two requirements with tests:
  - in XML an empty element means that the field is not sent, as in CSV, and a single `<ticket>` or `<tag>` is still read as an array;
  - a file with a UTF-8 byte order mark is imported in all three formats.
- **What AI got wrong / what I corrected:** the new tests and checks showed these problems, which AI then fixed:
  - `fast-xml-validator` declares a `ValidationError` class in its types but does not export it, so `instanceof` threw and broken XML returned 500.
  - Under Jest, `instanceof TypeError` did not match the `TextDecoder` error, so a file that was not UTF-8 returned 500; replaced with `isUtf8`.
  - The XML parser trimmed each text part around CDATA and removed spaces inside a value; trimming now happens after parsing.
  - A Python script that was meant to edit two source files changed nothing and printed nothing (`python3` exits with code 137 here); the type check caught it.
- **Verification:**
  - `npm run typecheck`, `npm run lint`, `prettier --check` and `npm run build` are clean.
  - `npm run test:coverage`: 98 tests pass. Coverage: statements 97.68%, branches 92.75%, functions 100%, lines 99.27%.
  - curl against the built server with temporary files: all three formats, with and without a byte order mark, return the expected summary; broken files, an empty file and a `DOCTYPE` → 400; a file over 1 MB → 413; a JSON body or an unknown file type → 415. The two import examples in this README return 200.
  - `npm audit --omit=dev` reports no vulnerabilities.
  - Record limit: before it was added, a 900 KB JSON file with 300,000 empty records produced a response of about 150 MB. AI reported this, and I required a limit of 1000 records. With the limit, that file and a file with 1001 records return 400 `INVALID_FILE` and store nothing; 1000 records are imported.
- **Sample data (separate session):**
  - **Model / effort / mode:** Claude Haiku 5.5, medium effort; one prompt, no plan step, changes made directly
  - **Prompt:** (translated from Ukrainian) "Read homework-2/docs/PLAN.md (step 5), the sample data requirements in homework-2/TASKS.md and the Bulk import section of homework-2/README.md. Create sample_tickets.csv (50), sample_tickets.json (20) and sample_tickets.xml (30), plus invalid files for each format: broken syntax, invalid fields and an empty file. Use English, made-up data, @example.com emails only, and varied category, priority, status and texts for future classification. Do not change code. Import each file through curl, show the summaries and count the records separately. Do not commit."
  - **AI proposal → my decision:** 12 files in `tests/fixtures/`, the location from TASKS.md and PLAN.md: 50, 20 and 30 valid records, and for each format `invalid_syntax.*`, `invalid_fields.*` and `empty.*`. Accepted as proposed.
  - **What AI got wrong / what I corrected:**
    - `invalid_fields.csv` was meant to have 2 valid rows, but it has 1: each of the other six rows breaks one rule. I kept the file, because the API result is correct.
    - The first curl upload used `--form-string`, which sent the path as text instead of a file; I re-ran it with `-F`.
  - **Verification:**
    - Record counts from the files (`wc`, `jq length`, `grep -c`): CSV 50, JSON 20, XML 30.
    - Valid files: HTTP 200 with `successful` 50, 20 and 30 and `failed` 0.
    - Syntax errors → 400 `INVALID_FILE`; empty files → 400 `File is empty`.
    - Invalid fields → 200 with partial success: CSV 1 of 7, JSON 2 of 5, XML 2 of 5.
    - `GET /tickets` returned 105 tickets: 100 from the valid files plus 5 valid records from the invalid-field files.

### Step 6 — Auto-classification

- **Model / effort / mode:** plan: Claude Opus 5.5 in Plan mode; implementation: Claude Sonnet 5.5
- **Prompt:** (translated from Ukrainian) "Read homework-2/docs/PLAN.md (step 6), homework-2/CLAUDE.md and Task 2 in TASKS.md. Make a plan for auto-classification: category and priority rules, keyword conflicts, the confidence formula, the auto_classify flag for create and import, override through PUT, logging. Make no changes, plan first."
- **Memory check first:** in a new session I asked for the stack, endpoints and error format with a source for each fact, and for the import history from claude-mem.
- **AI proposal → my decision:** keyword rules in a pure function, weighted category scores with a fixed tie order, the confidence formula above, and an injected decision log. I decided that explicit values are kept on create and import, and that the endpoint replaces manual values.
- **What AI got wrong / what I corrected:**
  - The plan counted "steps to reproduce" twice, because it contains "to reproduce". I required one match per fragment of text.
  - The plan counted `crash`, `crashes` and `crashed` as separate keywords, which inflated confidence. I required variants to count once.
  - A Python script that was meant to edit the source files changed nothing (`python3` exits with code 137 here). AI noticed it with `git status` and applied the edits with Node.
- **Verification:**
  - `npm run typecheck`, `npm run lint`, `prettier --check` and `npm run build` are clean.
  - `npm run test:coverage`: 136 tests pass. Coverage: statements 98.33%, branches 93.61%, functions 100%, lines 99.47%.
  - curl against the built server: create with and without the flag, an explicit value, the endpoint, a `PUT` override and re-classification; `auto_classify=yes` → 400, unknown id → 404. Importing `sample_tickets.csv` with the flag classified 50 of 50 tickets.
- **Final check before the commit (separate session, autonomous mode):**
  - **Model / effort / mode:** Claude Sonnet 5.5; autonomous mode: I allowed the AI in advance to edit, verify and commit, and the edits were not approved one by one
  - **Prompt:** (translated from Ukrainian) "Work autonomously. Step 6: check that the implementation matches the plan for step 6 and Task 2, finish what is missing, run the checks and curl, commit."
  - **What AI got wrong / what I corrected:** the AI found that a keyword of several words was not detected when a line break or a double space split it (`production\ndown` gave `medium`). It reproduced the problem, collapsed whitespace before matching and added a test. I have not reviewed this change by hand yet.
  - **Verification:**
    - `npm run typecheck`, `npm run lint`, `prettier --check` and `npm run build` are clean.
    - `npm run test:coverage`: 137 tests pass. Coverage: statements 98.33%, branches 93.61%, functions 100%, lines 99.47%.
    - curl against the built server: an example for each category and priority, two keyword conflicts, a text without keywords (`other` / `medium`), create without the flag, the endpoint, a `PUT` override, re-classification, an explicit value, 400 and 404. Import with the flag classified 50, 20 and 30 sample tickets; on the CSV file the classifier agrees with the category in the file for 36 of 50.

### Step 8 — Web front-end

- **Model / effort / mode:** Claude Sonnet 5.5; autonomous mode: I allowed the AI in advance to install the listed packages, write the code, verify it and commit. I did not approve the edits or the decisions one by one.
- **Prompt:** (translated from Ukrainian) "Work autonomously. Step 8: a front-end in homework-2/client/ (React + Vite + TypeScript, Vite proxy to the API), all UI requirements of Task 5, client-side validation, responsive." The prompt also listed the allowed packages and the checks, including all 6 UI requirements with real data in a browser at widths including 375 px.
- **AI proposal and decisions (made by the AI, not yet reviewed by me):** a two-pane layout with the priority shown on the edge of each row; screens in the URL hash instead of a router; the model shared with the API; only changed fields sent by `PUT`; a confirmation before auto-classify replaces a manual override; no delete button, because Task 5 does not ask for it. It used the `frontend-design` skill for the design and `web-design-guidelines` for a review.
- **What AI got wrong / what it corrected:**
  - After a field was edited, an empty server-error entry hid its client-side error, so an invalid value was not marked. A browser check found it.
  - At 375 px the import error table broke words in the middle and the header buttons wrapped. Found by looking at screenshots.
  - The type check of the shared model picked up React 17 types from a folder outside the repository. Fixed in `client/tsconfig.json` and checked in an isolated copy of the client.
  - Some first failures came from the temporary check script, which selected a filter instead of the form field with the same name.
- **Review (`web-design-guidelines`):** fixed: long text in list rows, hover states, tap highlight, space for the bottom message, `autocomplete` and `name` attributes, `Intl` percentages, non-breaking space in "1 MB", `translate="no"` on identifiers, a next step in one error message. Kept on purpose: sentence case instead of Title Case; `theme-color` matches the header, not the page; no `overscroll-behavior: none` on the page, to keep swipe navigation; no outline on the headings that receive focus from code.
- **Verification:**
  - `client/`: `npm run typecheck`, `npm run lint`, `npm run build` and `prettier --check` are clean.
  - Backend after moving the limits into the shared model: `typecheck`, `lint`, `build` and `prettier --check` are clean; `npm run test:coverage`: 137 tests pass, statements 98.34%, branches 93.61%, functions 100%, lines 99.48%.
  - Headless Google Chrome 158, driven by a temporary script over the DevTools Protocol (not committed), with the sample files: 64 checks of the six UI requirements, 38 checks of layout at 375 px (also 320 and 900 px), keyboard use and server field errors, 11 checks with the API stopped or slow, 2 checks of the production build and 4 of the unsaved-changes warning. All passed on the final run.
  - **Not checked:** Safari on desktop and iOS, a real touch device and a screen reader.

### Autonomous session (2026-12-01) — Fix: API port busy

- **Model / effort / mode:** Claude Sonnet 5.5; autonomous mode: I gave one prompt for steps 7 to 11 and did not approve the edits or the decisions one by one. Every step below is a separate local commit; nothing was pushed.
- **Prompt:** (translated from Ukrainian) "Work autonomously: bring HW2 to a finished state. Fix the listen error in server.ts, write the test suite with the exact counts from TASKS.md, write the documentation with different models, run two independent reviews, do the final check. No push and no PR."
- **What AI found:** Express 5 passes the `listen` error (for example `EADDRINUSE`) to the callback, and `src/server.ts` printed "listening" anyway.
- **Fix:** the callback throws the error, so the process exits with a non-zero code.
- **Test:** the test starts `src/server.ts` as a child process on a busy port and checks the exit code and the `EADDRINUSE` message. Without the fix it fails (`Expected: not 0`).
- **Verification:** `npm run typecheck`, `npm run lint` and `prettier --check` are clean; `npm run test:coverage`: 138 tests pass.

### Step 7 — Test suite (autonomous session)

- **Model / effort / mode:** Claude Sonnet 5.5; autonomous mode (see the entry above): no plan approval, no table "file → cases" approved by me in advance. Counts were taken from `TASKS.md`.
- **Prompt:** (translated from Ukrainian) "Step 7: exactly the number of `it()` blocks from `TASKS.md` in each file: 11, 9, 6, 5, 5, 10, 5, 5. Do not delete valuable checks: merge similar cases into one `it()` with several assertions; no `it.each`. New files `test_integration` and `test_performance`. Coverage above 85%."
- **AI proposal → decision (made by the AI):** counts are exact, not a minimum. The 138 existing tests (many of them `it.each` rows) were regrouped into 46; every case became a loop inside one `it()`, and each loop asserts the case name together with the result, so a failure names the case. Nothing was dropped: the coverage of the suites that existed before is identical before and after (statements 98.34%, branches 93.61%, functions 100%, lines 99.48%).
- **Integration tests:** lifecycle; import of the three sample files with auto-classification; 30 concurrent creates and 90 concurrent reads, updates and filtered lists; a combined category and priority filter checked against the unfiltered list for every combination in the sample data; the fifth test is the decision of step 3 (create with `?auto_classify=true` → `PUT` override → `DELETE` → `GET` 404).
- **Performance tests:** five benchmarks with my own limits, about 5 to 15 times the measured time, so that a slow machine does not fail them. Each prints its measured time (`[benchmark] ...`); the documents quote only these measured values.
- **What AI got wrong / what it corrected:** the first draft of the table loops lost `as const`, so `noUncheckedIndexedAccess` reported `string | undefined` (fixed in six places); `--verbose` shows no per-test lines in this environment unless `--reporters default` is added.
- **Verification:** `npm run typecheck`, `npm run lint` and `prettier --check` are clean; `npm test -- --verbose`: 8 suites, 56 tests (11 + 9 + 6 + 5 + 5 + 10 + 5 + 5); `npm run test:coverage`: statements 98.34%, branches 93.61%, functions 100%, lines 99.48%. The test for the busy port fails without the fix of the previous entry.

### Step 9 — Documentation and demo (autonomous session)

- **Model / effort / mode:** the main session (Claude Sonnet 5.5, autonomous mode) wrote `demo/demo.sh` and gave each document to a separate subagent with the model and effort from the table in the Documentation section: `ARCHITECTURE.md` — opus, high; `API_REFERENCE.md` — sonnet, medium; `README.md` — sonnet, medium; `TESTING_GUIDE.md` — haiku, high; `HOWTORUN.md` — haiku, medium. The five subagents ran in parallel, each on its own API port, so none of them used port 3000.
- **Prompt (main session to each subagent):** the file to write, the audience from `TASKS.md`, the files to read first, the required content, the only benchmark numbers allowed (measured in step 7), "run every command you document", "no placeholders", and the files they must not touch. For `README.md`: keep the AI Workflow Log byte-for-byte.
- **What the subagents got wrong or found:**
  - The README subagent wrote the screenshot captions without opening the images. I opened them and corrected six captions (for example, `memory_enabled.png` is the `/memory` dialog, not the plugin list).
  - The README draft said that `POST` and `PUT` accept JSON only (import takes multipart) and did not list 413 for them; the table is corrected.
  - The email error message in the draft was "Invalid email"; the API returns "Invalid email address" (`API_REFERENCE.md` has the real text).
  - The test title in `test_integration` said 60 concurrent requests; the test sends 90 (30 ids × 3). Fixed in the title.
  - The architecture subagent noticed that Express sends `X-Powered-By` and that `listen` binds all interfaces; both are in the security section and are left for the review step.
- **Verification by the main session:** all 34 cURL commands of `API_REFERENCE.md` and the cURL blocks of the other documents ran against a live API (no connection or shell errors; statuses as documented); `demo/demo.sh` ran to the end (create → import 50/50 → classify → filter); the Mermaid diagrams (6 in total) were checked by reading only, because there is no Mermaid renderer here, so **the GitHub preview has not been checked**. The guide commands for the UI were not repeated by me.

### Step 10 — Review: code and security (autonomous session)

- **Model / effort / mode:** two independent read-only subagents, both `opus` with high effort, in separate contexts: one code review (`code-review` skill) and one security review (`security-review` skill, applied by hand because the skill's own subagents were not used). The main session (Claude Sonnet 5.5) checked each finding itself before any change.
- **Prompt:** review the diff of `homework-2-submission` against `main`; for each finding give the file and line, a concrete failure scenario, confidence and a reproduction that was actually run; do not edit files; use a separate API port.
- **Fixed (confirmed, each with a check inside an existing `it()`; the test counts are unchanged):**
  - **CSV header check was quadratic** (`header.indexOf` for each column): a 60,000-column header blocked the event loop for 3.1 s (the reviewer measured 35 s for 200,000 columns). Now the check uses a `Set`, and a CSV with more than 50 columns is rejected with 400 before that. The test sends 60,000 columns and expects a quick 400.
  - **CSV header names were not trimmed** (`customer_id, customer_email`): every row failed with "Unknown field". Names are trimmed now.
  - **The API listened on all interfaces** and has no authentication: it now binds to `127.0.0.1` (`HOST` overrides it). The test starts the server and checks that a non-loopback address of the machine refuses the connection.
  - **`X-Powered-By: Express`** is disabled.
  - **Docs:** the API reference now says that the XML root must be `<tickets>` and that `<!DOCTYPE` is rejected anywhere in the text; the limits and `HOST` are documented.
- **Not fixed, with the reason:**
  - **`overridden` stays `true` after a `PUT` that restores the classifier's values** (code review, confirmed). It is a documented limitation since step 6; the UI text is slightly misleading, but nothing is lost. Left for the owner to decide.
  - **A `<!DOCTYPE` inside CDATA rejects the file** (confirmed): a conservative rule that is documented in the README and in the API reference.
  - **CSV rows of only commas count as failed records**: a design choice; the failed count is visible in the summary.
  - **The unsaved-changes warning does not cover browser Back** (plausible, not run in a browser): already listed as not done.
  - **The error report is large for many unknown columns** (a 1 MB CSV gave a 26 MB response, confirmed): the column limit of 50 reduces it for CSV (at most about 50,000 errors); the same amplification for JSON and XML records with many unknown keys was not reproduced or limited.
  - **Memory growth of the store and the classification log, no pagination, an empty `PORT` meaning port 0, import without an `Origin` check (CSRF; the response cannot be read), DNS rebinding, CSV formula text stored as is:** low impact for an in-memory local app without export; recorded, not changed.
- **Checked and found safe by the security review:** XML DOCTYPE, entity expansion and deep nesting; `__proto__` and `constructor` keys in JSON, CSV and XML; ReDoS in the classifier; no `dangerouslySetInnerHTML` in the client; `npm audit --omit=dev` reports 0 vulnerabilities; no secrets, absolute paths or personal data in the committed files.
- **Verification:** the three new checks fail on the old code and pass on the new (4 tests failed before the fix: health headers, host binding, the two CSV tests); `npm run typecheck`, `npm run lint` and `prettier --check` are clean; `npm test`: 8 suites, 56 tests; the client was not changed.

### Step 11 — Final check (autonomous session)

- **Model / effort / mode:** Claude Sonnet 5.5, autonomous mode; no push and no pull request.
- **Prompt:** (translated from Ukrainian) "Clean run strictly by HOWTORUN.md (`npm ci` in both packages, lint, typecheck, test, coverage, build, start the API and the UI); scan `homework-2/` for secrets, personal data, absolute paths and junk files; run `/homework-pr-check 2`."
- **What was done:**
  - `npm ci` in `homework-2/` and `homework-2/client/`, then `lint`, `typecheck`, `test`, `test:coverage`, `build` and `prettier --check` in both packages: all exit 0; 8 suites, 56 tests; coverage statements 98.37%, branches 93.68%, functions 100%, lines 99.49%.
  - The API (`npm run dev`, port 3000 was free) and the UI (`npm run dev` in `client/`, port 5173) started; `/health` returned 200; the Vite proxy returned the ticket list and imported `sample_tickets.json` (20 of 20); `./demo/demo.sh` ran to the end. The servers were stopped afterwards.
  - Scan of the tracked files: no `.env`, keys, `node_modules`, `coverage/`, `dist/` or `.DS_Store`; no absolute paths, names or e-mail addresses other than `@example.com`; `docs/PLAN.md` is not tracked. The 14 screenshots were opened and contain no personal data; the captions were corrected to what the images show.
- **What AI got wrong / what I corrected:** the HOWTORUN text said that `PORT` is the only variable after `HOST` had been added; a first version of the new server test hung, because the blocking socket listened on all interfaces and no longer conflicted with the loopback bind (the test blocks `127.0.0.1` now); stray processes of the review subagents (`tsx watch`, idle) were found and stopped.
- **Not done:** `/homework-pr-check 2` cannot be started by the AI (the skill is reserved for the user), so it was not run; run it before the pull request. Safari desktop and iOS were not checked.
