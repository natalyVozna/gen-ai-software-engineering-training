# How to Run: Support Ticket System (Homework 2)

This guide explains how to set up, run, test and check the project. The project has two npm packages:

- **API** (`homework-2/`): Node.js, Express and TypeScript. Storage is in memory.
- **Web UI** (`homework-2/client/`): React, Vite and TypeScript. It calls the API through the Vite dev-server proxy.

For the design, see [README.md](README.md). For endpoints, see [API_REFERENCE.md](API_REFERENCE.md). For the code layout, see [ARCHITECTURE.md](ARCHITECTURE.md). For the full test strategy, see [TESTING_GUIDE.md](TESTING_GUIDE.md).

All commands below are run from the repository's `homework-2/` folder unless a step says otherwise.

---

## 1. Environment Setup

### Prerequisites

| Tool | Required version | Check |
|---|---|---|
| Node.js | `^20.19.0 \|\| ^22.13.0 \|\| >=24` (declared in `engines` in both `package.json` files) | `node -v` |
| npm | Ships with Node.js (verified with npm 11) | `npm -v` |

If `node -v` shows a version outside the supported range, install a matching release (for example, with `nvm install 24` or `nvm use 24`).

### Install dependencies

Each package has its own `package-lock.json`, so install with `npm ci` in both folders:

```bash
cd homework-2
npm ci

cd client
npm ci
cd ..
```

Verify the installation:

```bash
cd homework-2 && npm ls --depth=0
cd client && npm ls --depth=0
```

### Environment variables

This project needs **no `.env` file** and no secrets. The only environment variable is:

| Variable | Used by | Default | Purpose |
|---|---|---|---|
| `PORT` | API (`src/server.ts`) | `3000` | Port the API listens on |
| `HOST` | API (`src/server.ts`) | `127.0.0.1` | Address the API binds to; set `HOST=0.0.0.0` only on a trusted network (the API has no authentication) |

The UI reads no environment variables. The API address is fixed in `client/vite.config.ts`, which proxies `/tickets` to `http://localhost:3000`. Because of this, the API must run on port 3000 whenever you use the UI.

---

## 2. Run the Project

Use two terminals.

### Step 1: Start the API

In terminal 1, from `homework-2/`:

```bash
npm run dev
```

`npm run dev` runs `tsx watch src/server.ts`, so the API restarts when you change a file. Expected output:

```
Ticket API listening on http://127.0.0.1:3000
```

To run the compiled build instead:

```bash
npm run build
npm start
```

### Step 2: Check the API

In terminal 2:

```bash
curl -i localhost:3000/health
```

Expected result: `HTTP/1.1 200 OK` and the body `{"status":"ok"}`.

### Step 3: Start the Web UI

In terminal 2, from `homework-2/client/`:

```bash
cd client
npm run dev
```

Open **http://localhost:5173** in a browser. Vite forwards every `/tickets` request to the API on port 3000, so the browser does not need CORS settings.

### Step 4: Load sample data (optional)

The `tests/fixtures/sample_tickets.csv` file contains 50 tickets. Import them with automatic classification:

```bash
curl -F 'file=@tests/fixtures/sample_tickets.csv' 'http://localhost:3000/tickets/import?auto_classify=true'
```

Expected response (shape):

```json
{"total":50,"successful":50,"failed":0,"errors":[]}
```

Refresh the UI to see the tickets. JSON and XML samples are in the same folder (`sample_tickets.json`, `sample_tickets.xml`).

**Note:** the storage is in memory. All tickets and classification logs are lost when the API restarts. Import the sample data again after each restart.

### Step 5: Run the demo (optional)

With the API running, run the end-to-end demo script from `homework-2/`:

```bash
./demo/demo.sh
```

The script creates a ticket, imports the sample CSV, classifies the new ticket, filters tickets, and prints the total count. It finishes with exit code 0 when every step succeeds. To run it against another API address, set `BASE_URL`:

```bash
BASE_URL=http://localhost:3100 ./demo/demo.sh
```

### Stop the servers

Press `Ctrl+C` in each terminal. `tsx watch` and Vite both stop cleanly with this key.

---

## 3. Testing Guide

Run these commands from `homework-2/` unless noted. None of them needs a running API, except where noted.

| Check | Command | Expected result |
|---|---|---|
| API tests (Jest + Supertest) | `npm test` | 8 test suites, 56 tests, all passing |
| API tests with coverage | `npm run test:coverage` | Same results, and the coverage gate passes. The gate is 85% for branches, functions, lines and statements (`jest.config.js`). Command exits 0 when the gate passes. |
| API type check | `npm run typecheck` | No errors (`tsc --noEmit`) |
| API lint | `npm run lint` | No errors (ESLint) |
| Formatting | `npx prettier --check .` | `All matched files use Prettier code style!` |
| API build | `npm run build` | Compiles to `dist/` without errors |
| UI type check | `cd client && npm run typecheck` | No errors |
| UI lint | `cd client && npm run lint` | No errors |
| UI formatting | `cd client && npx prettier --check .` | `All matched files use Prettier code style!` |
| UI build | `cd client && npm run build` | Type-checks, then builds to `client/dist/` |

The test suite is in `tests/`. Its fixtures (valid and invalid CSV, JSON and XML files) are in `tests/fixtures/`. For what each suite covers, see [TESTING_GUIDE.md](TESTING_GUIDE.md).

### Manual verification

With the API running on port 3000 and the UI running on port 5173:

1. **Health:** `curl -i localhost:3000/health` returns `200 OK` with `{"status":"ok"}`.
2. **Create a ticket:**

   ```bash
   curl -i -H 'Content-Type: application/json' localhost:3000/tickets -d '{
     "customer_id": "DEMO-001",
     "customer_email": "demo.user@example.com",
     "customer_name": "Demo User",
     "subject": "Cannot log in",
     "description": "Critical: the login page rejects my password since this morning."
   }'
   ```

   The response is `201 Created` and the ticket has an `id`.
3. **Import:** run the sample import from Step 4. The response counts 50 successful tickets.
4. **UI:** open http://localhost:5173. Check that the list shows tickets, that filters work, that creating a ticket shows a success message, and that an invalid form shows validation errors.

---

## 4. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `Error: listen EADDRINUSE: address already in use :::3000` and the API exits | Port 3000 is used by another process, such as a previous API run. The API does not start on a busy port. | Stop the other process, or find it with `lsof -nP -iTCP:3000 -sTCP:LISTEN`. To run the API on another port, use `PORT=3100 npm run dev`. The UI cannot use that API, because `client/vite.config.ts` proxies to port 3000. Use port 3000 for the UI. |
| `node -v` shows a version outside `^20.19.0 \|\| ^22.13.0 \|\| >=24`, or `npm ci` reports an engine error | Node.js is too old or not in the supported range | Install a supported version (for example, `nvm install 24`), then run `npm ci` again in both folders. |
| `npm ci` fails with a missing lock file | A `package-lock.json` is missing | Both `homework-2/` and `homework-2/client/` must contain `package-lock.json`. Restore it from the repository. Do not run `npm install` to replace it. |
| The UI loads, but ticket requests fail, or Vite logs `http proxy error` with `ECONNREFUSED` | The API is not running on port 3000 | Start the API (Step 1). Then reload the page. |
| Import returns `413 PAYLOAD_TOO_LARGE` with `File must not exceed 1 MB` | The import file is larger than 1 MB (`IMPORT_MAX_BYTES`) | Split the file into smaller files and import each part. |
| Import returns `400 VALIDATION_ERROR` about one file | The request has no file, or it has extra fields | Send exactly one file in the `file` form field, as in Step 4. |
| `curl -i localhost:3000/health` returns "Connection refused" | The API is not running | Start it with `npm run dev`, then try again. |
| Tickets disappear after restart | Storage is in memory | This is expected. Import the sample data again. |
| `./demo/demo.sh` says "The API is not reachable" | The API is not running, or `BASE_URL` points to the wrong address | Start the API, or set `BASE_URL` to the address where it runs. |
| `./demo/demo.sh` says "Permission denied" | The script is not executable | Run `chmod +x demo/demo.sh` once, then run it again. |

---

## 5. Related Documents

- [README.md](README.md): project overview, design decisions, and AI tools used
- [API_REFERENCE.md](API_REFERENCE.md): endpoints, request formats and error responses
- [ARCHITECTURE.md](ARCHITECTURE.md): folder layers and components
- [TESTING_GUIDE.md](TESTING_GUIDE.md): test suites, fixtures and coverage
