# Testing Guide

This guide is for QA engineers. It explains how the automated tests are organized, how to run them, where the sample data is, what to check by hand, and the measured performance numbers.

The system under test is the ticket API in `src/` (Express, in-memory storage) and the React client in `client/`. Requirements are in [TASKS.md](TASKS.md); the project overview and API details are in [README.md](README.md).

---

## 1. Test pyramid

The tests are grouped in layers. Lower layers are fast and narrow; higher layers exercise more of the system at once.

```mermaid
flowchart BT
    unit["Unit-level tests<br/>test_ticket_model, classifier rules in test_categorization,<br/>parsers in test_import_csv, test_import_json, test_import_xml"]
    api["API tests with Supertest<br/>test_ticket_api, plus the API parts of test_categorization<br/>and the import tests"]
    integration["Integration and performance<br/>test_integration (workflows), test_performance (benchmarks)"]
    manual["Manual checks<br/>cURL commands, browser UI at 375 px, Safari (not yet verified)"]
    unit --> api --> integration --> manual
```

- **Unit-level (bottom):** validation schemas, the classifier rules and the CSV, JSON and XML parsers. The import test files call the import endpoint through Supertest, so they exercise the parsers inside one process; they sit in this layer because their focus is parsing and validation rules.
- **API (middle):** HTTP status codes, error format, filters, partial updates and auto-classification through the routes.
- **Integration and performance (upper):** complete workflows across several endpoints, concurrent requests, and timed benchmarks.
- **Manual (top):** checks a person performs with cURL and in the browser, listed in section 6.

---

## 2. How to run the tests

Requirements: Node.js `^20.19.0 || ^22.13.0 || >=24` (see `engines` in `package.json`). Install dependencies once in each package:

```bash
cd homework-2
npm install
cd client
npm install
```

### Backend (API and tests)

Run from `homework-2/`:

| Command | What it does |
|---|---|
| `npm test` | Runs all 8 Jest suites (56 tests) and prints the `[benchmark]` lines |
| `npm run test:coverage` | Runs the same suites with coverage; fails if any global threshold is below 85% |
| `npx jest tests/test_import_csv.test.ts` | Runs a single test file (any file from section 3) |
| `npm test -- --verbose --reporters default` | Prints every test name with its result; `--verbose` alone prints no per-test lines in this setup |
| `npm test -- tests/test_performance.test.ts` | Runs only the benchmarks and prints their measured times |
| `npm run typecheck` | Type-checks `src/` and `tests/` without emitting files |
| `npm run lint` | Runs ESLint on the project |

### Client (React front-end)

Run from `homework-2/client/`:

```bash
npm run typecheck
npm run lint
npm run build
```

`npm run build` runs the TypeScript check and then builds the production bundle with Vite into `client/dist/`.

The client has no automated tests; its checks are type, lint and build. The UI behavior is covered by the manual checklist in section 6.

---

## 3. Test files

There are 8 test files with 56 `it()` blocks in total. Where similar cases belong together, they are merged into one `it()` that loops over the cases, and each loop asserts the case name together with its result, so a failure names the case. The project does not use `it.each`.

| File | `it()` blocks | Layer | What it covers |
|---|---|---|---|
| `test_ticket_api.test.ts` | 11 | API (Supertest) | `/health` and the 404 error format; body and URL parse errors mapped to 400, 413 and 415; 500 without leaking details; a busy port makes the server exit with an error (it starts `src/server.ts` as a child process); `POST /tickets` create, read and field errors; unknown fields, unsupported content types and missing bodies on `POST` and `PUT`; filters (combined, and invalid values); partial `PUT`, metadata replacement and an empty body; `DELETE` (204) and 404; upload errors on `POST /tickets/import`, a non-multipart body (415) and the 1 MB file limit (413) |
| `test_ticket_model.test.ts` | 9 | Unit (schemas and service) | Defaults on create and none on a partial update; required fields; email format; subject 1-200 and description 10-2000 characters; a subject of only spaces; enum values, including `metadata`; `resolved_at` set on create as `resolved` or `closed`, kept on later edits, cleared on reopen |
| `test_import_csv.test.ts` | 6 | Parser (through the import endpoint) | Rows with tags, metadata and empty cells; UTF-8 BOM; quoted commas, quotes and line breaks; row errors and an unknown column; broken structure (unclosed quote, wrong cell count, duplicate column) returns 400 and creates nothing; empty file, header without rows and non-UTF-8 text return 400 |
| `test_import_json.test.ts` | 5 | Parser (through the import endpoint) | Array import with and without BOM; invalid records reported with their row number; 1000 records accepted and 1001 rejected with nothing stored; broken syntax, an object instead of an array, an empty array and a blank file return 400; format chosen by extension or `Content-Type`; 415 for an unknown file type |
| `test_import_xml.test.ts` | 5 | Parser (through the import endpoint) | Tickets with tags and metadata, a single `<ticket>`, BOM, character references and CDATA; empty elements treated as not sent; empty required elements and an empty `<ticket>` reported; malformed XML returns 400 "not well-formed"; wrong root or structure, unsafe element names and a `<!DOCTYPE>` declaration are rejected |
| `test_categorization.test.ts` | 10 | Classifier (5), API (4), log (1) | Every category and priority is detected; defaults to `other` and `medium`; priority conflicts take the highest level; category ties follow the fixed order; subject keywords weigh more and confidence is capped at 0.95; whole-word matching, phrases split by line breaks, and keyword variants counted once; `?auto_classify=true` on create, invalid flag returns 400; explicit values kept on create and import and marked `overridden`; `POST /tickets/:id/auto-classify` replaces values and returns 404 for an unknown id; a manual `PUT` marks an override; the in-memory decision log |
| `test_integration.test.ts` | 5 | Integration | Full lifecycle: create, read, update, resolve, reopen, delete; import of `sample_tickets.csv`, `.json` and `.xml` with auto-classification (100 tickets); 30 concurrent creates, then 90 concurrent requests (a GET, a PUT and a filtered list for each ticket); a category and priority filter checked against the unfiltered list for every combination in the sample data; create with auto-classification, manual override, delete and then 404 |
| `test_performance.test.ts` | 5 | Performance | 500 sequential creates; import of 1000 records in CSV, JSON and XML; list and filter of 5000 tickets; classification of 5000 tickets of about 2000 characters; 200 concurrent requests. Each has a time limit (section 7) |

The layers are the same as in section 1: `test_ticket_model` is unit-level, `test_ticket_api` is API-level, and the two files `test_integration` and `test_performance` are the top layer.

---

## 4. Coverage

- **Threshold:** 85% for statements, branches, functions and lines, applied globally to the backend. Files under `src/**/*.ts` are measured, except `src/server.ts` (the process entry point). The client is not measured.
- **Command:** `npm run test:coverage` from `homework-2/`. The table is printed in the terminal, and the HTML and text reports are written to `coverage/` (git-ignored).

Last measured values for all backend files:

| Metric | Value | Threshold |
|---|---|---|
| Statements | 98.37% | 85% |
| Branches | 93.68% | 85% |
| Functions | 100% | 85% |
| Lines | 99.49% | 85% |

The lowest per-file branch coverage in that run was in `src/services/importParsers/json.ts` (75%) and `src/services/importParsers/csv.ts` (80%). Their uncovered branches are the ones to look at first when adding tests.

---

## 5. Sample test data

Sample and negative files are in [tests/fixtures/](tests/fixtures/):

| File | Purpose |
|---|---|
| `sample_tickets.csv` | 50 valid tickets |
| `sample_tickets.json` | 20 valid tickets |
| `sample_tickets.xml` | 30 valid tickets |
| `invalid_syntax.csv`, `.json`, `.xml` | Broken syntax (unclosed quote, missing bracket, unclosed tag) |
| `invalid_fields.csv`, `.json`, `.xml` | Valid files that mix valid and invalid records |
| `empty.csv`, `.json`, `.xml` | Zero-byte files |

Of these, the automated tests read only the three `sample_tickets.*` files (in `test_integration`). The invalid and empty files are for manual and API checks; the automated tests build equivalent inputs inline.

Expected results of importing each file with `POST /tickets/import` (observed on the running API):

| File | HTTP | Response |
|---|---|---|
| `sample_tickets.csv` | 200 | total 50, successful 50, failed 0 |
| `sample_tickets.json` | 200 | total 20, successful 20, failed 0 |
| `sample_tickets.xml` | 200 | total 30, successful 30, failed 0 |
| `invalid_syntax.csv` | 400 | `INVALID_FILE`, "CSV is not valid: ..." |
| `invalid_syntax.json` | 400 | `INVALID_FILE`, "JSON is not valid: ..." |
| `invalid_syntax.xml` | 400 | `INVALID_FILE`, "XML is not well-formed: ..." |
| `invalid_fields.csv` | 200 | total 7, successful 1, failed 6 (each error has `row` and `field`) |
| `invalid_fields.json` | 200 | total 5, successful 2, failed 3 |
| `invalid_fields.xml` | 200 | total 5, successful 2, failed 3 |
| `empty.csv`, `empty.json`, `empty.xml` | 400 | `INVALID_FILE`, "File is empty" |

The API keeps tickets in memory. Imports of the `invalid_fields.*` files store their valid records, so restart the API before a clean run.

---

## 6. Manual testing checklist

### 6.1 API checks with cURL

Start the API from `homework-2/`:

```bash
npm run dev
```

It listens on http://localhost:3000 (`PORT` overrides the port). The examples use `jq` to read the id from a response; it must be installed.

Run these from `homework-2/`, so the relative file paths resolve.

- [ ] **Health:** `curl -i http://localhost:3000/health` returns 200 and `{"status":"ok"}`.
- [ ] **Create (201):**
  ```bash
  ID=$(curl -s -H 'Content-Type: application/json' http://localhost:3000/tickets \
    -d '{"customer_id":"CUST-001","customer_email":"jane.doe@example.com","customer_name":"Jane Doe","subject":"Cannot log in","description":"The login page rejects my password."}' | jq -r '.id')
  curl -i http://localhost:3000/tickets/$ID
  ```
  The new ticket has `status` `new`, `category` `other`, `priority` `medium` and `classification` `null`.
- [ ] **Validation (400):** send a body with `"customer_email":"not-an-email"` and `"description":"short"`. The response is `VALIDATION_ERROR` with a `details` entry for each field.
- [ ] **Unknown field (400):** add `"id":"x"` to a create body. The details say `Unknown field` for `id`.
- [ ] **Wrong content type (415):** `curl -i -H 'Content-Type: text/plain' http://localhost:3000/tickets -d 'x'` returns `UNSUPPORTED_MEDIA_TYPE`.
- [ ] **Not found (404):** `curl -i http://localhost:3000/tickets/00000000-0000-0000-0000-000000000000` returns `NOT_FOUND`. The same applies to `PUT` and `DELETE` on that id, and to `POST /tickets/:id/auto-classify`.
- [ ] **Filter (200):** `curl -i 'http://localhost:3000/tickets?category=billing_question&priority=high&status=new'` returns an array.
- [ ] **Invalid filter (400):** `curl -i 'http://localhost:3000/tickets?category=spam'` returns `VALIDATION_ERROR` with `category` in the details.
- [ ] **Partial update:** `curl -i -X PUT -H 'Content-Type: application/json' http://localhost:3000/tickets/$ID -d '{"priority":"low"}'` returns 200 and changes only `priority`.
- [ ] **Delete:** `curl -i -X DELETE http://localhost:3000/tickets/$ID` returns 204; a following `GET` returns 404.
- [ ] **Import each format (200):**
  ```bash
  curl -i -F "file=@tests/fixtures/sample_tickets.csv" http://localhost:3000/tickets/import
  curl -i -F "file=@tests/fixtures/sample_tickets.json" http://localhost:3000/tickets/import
  curl -i -F "file=@tests/fixtures/sample_tickets.xml" http://localhost:3000/tickets/import
  ```
  Each summary has `failed` 0 and a `total` of 50, 20 and 30.
- [ ] **Invalid files:** the `invalid_syntax.*` and `empty.*` files return 400 `INVALID_FILE`; the `invalid_fields.*` files return 200 with the partial counts from section 5.
- [ ] **Auto-classify on create:** `curl -i -H 'Content-Type: application/json' 'http://localhost:3000/tickets?auto_classify=true' -d '{"customer_id":"CUST-002","customer_email":"ben.young@example.com","customer_name":"Ben Young","subject":"Refund","description":"Please refund the invoice, this is blocking us."}'` returns 201 with `category` `billing_question`, `priority` `high` and `classification.overridden` `false`.
- [ ] **Invalid flag (400):** `?auto_classify=yes` returns `VALIDATION_ERROR` on create and on import.
- [ ] **Auto-classify endpoint (200):**
  ```bash
  ID=$(curl -s -H 'Content-Type: application/json' http://localhost:3000/tickets \
    -d '{"customer_id":"CUST-003","customer_email":"ben.young@example.com","customer_name":"Ben Young","subject":"Cannot log in","description":"Critical: the login page rejects my password."}' | jq -r '.id')
  curl -i -X POST http://localhost:3000/tickets/$ID/auto-classify
  ```
  The response has `category`, `priority`, `confidence`, `reasoning`, `keywords`, `classified_at` and `overridden`. For this text: `account_access`, `urgent`, confidence `0.95`, keywords `login`, `critical`, `password`.
- [ ] **Manual override:** after the call above, `curl -i -X PUT -H 'Content-Type: application/json' http://localhost:3000/tickets/$ID -d '{"priority":"low"}'` returns `priority` `low`, and `classification` keeps `priority` `urgent` with `overridden` `true`.

### 6.2 UI checks (Task 5)

Start the API first, then from `homework-2/client/` run `npm run dev` and open http://localhost:5173. Vite proxies `/tickets` to the API on port 3000.

Check each requirement with the sample files imported:

- [ ] **List and filters:** the list shows tickets; filtering by category, priority and status narrows the list; the filters are kept in the address bar (`#/?category=...`), so reload keeps them.
- [ ] **Create and edit with validation:** on **New ticket** and **Edit ticket**, an invalid email, a subject over 200 characters and a description under 10 characters are marked next to the field before sending. A server error is shown next to the matching field.
- [ ] **Edit sends only changes:** change one field and save; the ticket updates. Leaving the form after a change asks for confirmation (through a link, reload or closed tab).
- [ ] **Details:** a selected ticket shows its classification (category, priority, confidence, reasoning, keywords) and its metadata.
- [ ] **Import:** **Import** accepts a CSV, a JSON and an XML file. The result shows the totals and a table of failed records with row and field. Try `invalid_fields.csv` to see the table.
- [ ] **Auto-classify:** **Auto-classify** on a ticket shows category, priority, confidence, reasoning and keywords. If the ticket has a manual value that differs from the result, a confirmation is asked before it is replaced.
- [ ] **Feedback:** a success message appears at the bottom; an API error appears next to the field or action; a failed load shows **Try again**.
- [ ] **Not in the UI by design:** there is no delete button (use the cURL check in 6.1).

Responsive layout:

- [ ] At 375 px width, there is no horizontal page scroll, text and buttons stay inside the screen, and the list and the ticket are separate screens.
- [ ] At 900 px and wider, the list and the ticket details are shown side by side.
- [ ] Long subjects and long identifiers wrap instead of overflowing the row.

### 6.3 Safari desktop and iOS Safari: NOT yet verified, to be checked by QA

The team has not yet tested the UI in Safari. The development checks used headless Chrome only, and a Playwright WebKit run is not a substitute for real Safari. QA must check the items below on a real Mac (Safari) and a real iPhone (iOS Safari).

Safari desktop:

- [ ] The file picker opens from **Import** and accepts `.csv`, `.json` and `.xml` files; each file imports and the summary appears.
- [ ] The 900 px layout switch works in Safari and the page has no horizontal scroll at 375 px in responsive mode.
- [ ] Browser Back moves between screens (the screen is kept in the URL hash) and the list filters remain in the address bar.

iOS Safari (iPhone, portrait):

- [ ] The file picker opens from **Import** and a `.csv`, `.json` or `.xml` file chosen from Files imports correctly.
- [ ] Tapping any form field does not zoom the page.
- [ ] The success or error message at the bottom is not hidden under the Safari bottom toolbar, also when the toolbar collapses and expands while scrolling.
- [ ] The swipe-back gesture returns to the previous screen (for example from a ticket to the list) and keeps the filters.
- [ ] Buttons and list rows are easy to tap; the tap highlight does not obscure the text.

Other checks that were not run:

- [ ] A real touch device other than the iPhone above (Android or tablet).
- [ ] A screen reader pass over the forms and error messages.

---

## 7. Performance benchmarks

Each benchmark prints a line such as `[benchmark] import 1000 CSV records: 31 ms (limit 1000 ms)` and fails the test if the time reaches the limit. The times are in-process: Supertest calls the Express app without a network.

Run only the benchmarks from `homework-2/`:

```bash
npm test -- tests/test_performance.test.ts
```

Measured on an Apple M2 Pro with Node 24, over 4 runs:

| Benchmark (test name) | What it does | Measured range | Limit |
|---|---|---|---|
| create 500 tickets sequentially | 500 `POST /tickets` calls, one after another | 235-370 ms | 2500 ms |
| import 1000 CSV records | one `POST /tickets/import` with 1000 rows | 27-31 ms | 1000 ms |
| import 1000 JSON records | one import with 1000 records | 13-14 ms | 1000 ms |
| import 1000 XML records | one import with 1000 records | 78-87 ms | 1000 ms |
| list and filter 5000 tickets (20 requests) | 10 rounds of an unfiltered and a filtered `GET /tickets` on 5000 tickets | 149-156 ms | 1500 ms |
| classify 5000 tickets of about 2000 characters | 5000 calls of the classifier | 917-960 ms | 5000 ms |
| 200 concurrent requests | 100 `GET` and 100 `PUT` on one ticket, sent together | 42-45 ms | 1000 ms |

The limits are the test assertions. They leave a wide margin over the measured times so that a slower machine does not fail the suite; they are not service-level targets.
