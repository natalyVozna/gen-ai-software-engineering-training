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

Requires Node.js `^20.19.0 || ^22.13.0 || >=24`. The API and the front-end are two npm packages; run each in its own terminal.

### API

Run from `homework-2/`:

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

### Web front-end

Start the API first, then run from `homework-2/client/`:

```bash
npm install
npm run dev            # UI on http://localhost:5173
```

| Script | Purpose |
|---|---|
| `npm run dev` | Start the Vite dev server (port 5173, or the next free port) |
| `npm run build` / `npm run preview` | Type-check and build to `dist/`; serve the build on http://localhost:4173 |
| `npm run typecheck` | Type-check the client |
| `npm run lint` / `npm run format` | ESLint / Prettier |
| `npx prettier --check .` | Check formatting without changing files |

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

- **API connection:** Vite proxies `/tickets` to `http://localhost:3000` in `dev` and `preview`, so the browser sees one origin and the API needs no CORS setup. If the API runs on another port, change `client/vite.config.ts`. A deployment without Vite needs its own reverse proxy.
- **Screens:** the URL hash holds the screen (`#/`, `#/new`, `#/import`, `#/tickets/:id`, `#/tickets/:id/edit`), so reload and Back work without a router library.
- **Validation:** the rules and messages follow the API schema; enum values and length limits come from the shared `src/models/ticket.ts`. Errors returned by the API are shown next to the matching field.
- **Editing:** only the changed fields are sent. Leaving a changed form through a link, a reload or a closed tab asks for confirmation.
- **Layout:** two panes from 900 px; below that, the list and the ticket are separate screens. The colored edge of a row shows its priority, which is also written as text.
- **Limitations:** no delete button and no pagination; browser Back does not ask about unsaved changes; no dark theme. Safari (desktop and iOS) has not been checked yet.

---

## API (draft)

| Method and path | Success | Errors |
|---|---|---|
| `GET /health` | 200 | |
| `POST /tickets` | 201, the new ticket | 400, 415 |
| `POST /tickets/import` | 200, import summary | 400, 413, 415 |
| `GET /tickets` | 200, array of tickets | 400 |
| `POST /tickets/:id/auto-classify` | 200, the classification | 404 |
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

### Bulk import

Send one file of at most 1 MB and 1000 records as `multipart/form-data` in the `file` field:

```bash
printf '%s\n' \
  'customer_id,customer_email,customer_name,subject,description,tags,metadata_source' \
  'CUST-001,jane.doe@example.com,Jane Doe,Cannot log in,The login page rejects my password.,login;urgent,web_form' \
  > tickets.csv
curl -i -F 'file=@tickets.csv' localhost:3000/tickets/import
```

```json
{ "total": 1, "successful": 1, "failed": 0, "errors": [] }
```

- **Format:** chosen by the file extension (`.csv`, `.json`, `.xml`); for another extension, by the `Content-Type` of the file (`text/csv`, `application/csv`, `application/json`, `application/xml`, `text/xml`). Otherwise 415.
- **Encoding:** UTF-8, with or without a byte order mark.
- **Partial success:** valid records are created even if others fail. Each error has the record number `row` (from 1, without the CSV header), the `field` and a `message`.
- **Rejected file:** an empty file, a file without tickets or with more than 1000 records (valid or not), invalid syntax, a wrong structure or non-UTF-8 text returns 400 `INVALID_FILE`, and no ticket is created.
- **Records** follow the rules of `POST /tickets`: unknown and server-managed fields are errors.

**CSV:** the first line names the columns; `tags` are separated by `;`; metadata uses the `metadata_source`, `metadata_browser` and `metadata_device_type` columns. An empty cell means that the field is not sent. Every row needs as many cells as the header, and column names must be unique.

**JSON:** an array of tickets.

**XML:** an empty element means that the field is not sent. All values are read as text. A document with a `<!DOCTYPE` declaration is rejected, which rules out external and expanding entities; this also applies to that text inside a comment or CDATA.

```xml
<tickets>
  <ticket>
    <customer_id>CUST-001</customer_id>
    <customer_email>jane.doe@example.com</customer_email>
    <customer_name>Jane Doe</customer_name>
    <subject>Cannot log in</subject>
    <description>The login page rejects my password.</description>
    <tags>
      <tag>login</tag>
    </tags>
    <metadata>
      <source>web_form</source>
    </metadata>
  </ticket>
</tickets>
```

### Auto-classification

```bash
curl -i -H 'Content-Type: application/json' 'localhost:3000/tickets?auto_classify=true' -d '{
  "customer_id": "CUST-001",
  "customer_email": "jane.doe@example.com",
  "customer_name": "Jane Doe",
  "subject": "Cannot log in",
  "description": "Critical: the login page rejects my password."
}'
curl -i -X POST localhost:3000/tickets/<id>/auto-classify
```

```json
{
  "category": "account_access",
  "priority": "urgent",
  "confidence": 0.95,
  "reasoning": "Category account_access: matched \"login\", \"password\" (score 3). Priority urgent: matched \"critical\".",
  "keywords": ["login", "critical", "password"],
  "classified_at": "2026-11-30T13:00:26.136Z",
  "overridden": false
}
```

- **On create and import:** add `?auto_classify=true` (`true` or `false`; any other value or query parameter returns 400). A `category` or `priority` that is sent is kept; if it differs from the result, the ticket is marked `overridden`.
- **Endpoint:** replaces `category` and `priority`, including manual values, and resets `overridden`.
- **Manual override:** a `PUT` that sets `category` or `priority` to a value other than the classifier's marks the classification `overridden`. The `classification` object keeps the classifier's values.
- **Log:** each classification and override is kept in memory and printed as one JSON line with the ticket id, trigger (`create`, `import`, `endpoint`, `override`), category, priority, confidence, keywords, previous values (for a change) and time.

#### Rules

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

#### Limitations

- English keywords only; negation ("not critical") is not detected.
- Wording outside the lists gives `other`: on the 50 CSV sample tickets the classifier agrees with the category in the file for 36.
- A `PUT` that restores the classifier's values is not logged, and `overridden` stays `true`.
- The in-memory log has no endpoint and is lost on restart.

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
│   └── src/
│       ├── api.ts        # typed fetch calls and API errors
│       ├── route.ts      # screen and filters in the URL
│       ├── ticketForm.ts # form values, validation and request payloads
│       └── components/   # list, filters, details, forms and messages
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
  overridden: boolean      // true when a manual category or priority differs from the result
} | null
```

Required on create: `customer_id`, `customer_email`, `customer_name`, `subject`, `description`. Optional with defaults: `category` (`other` or the classifier result), `priority` (`medium` or the classifier result), `status` (`new`), `tags` (`[]`), `assigned_to` (`null`), `metadata` (each field optional, enums validated). The server sets `id`, `created_at`, `updated_at` and `resolved_at`.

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
| `VALIDATION_ERROR` | 400 | Invalid fields (`details` lists them); a missing or unexpected file in an import |
| `INVALID_JSON` | 400 | Malformed JSON body |
| `INVALID_FILE` | 400 | Import file cannot be read as tickets |
| `BAD_REQUEST` | 4xx | Other client errors, such as a broken gzip or multipart body or invalid percent-encoding in the URL |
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
- **Shared model:** the client imports `src/models/ticket.ts` (types, enum values and limits), so they are defined once. That file must stay free of dependencies.
- **Front-end dependencies:** React and Vite only; no router, form or UI library.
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
