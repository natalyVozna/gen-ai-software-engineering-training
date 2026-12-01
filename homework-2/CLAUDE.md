# Homework 2: Customer Support Ticket System

Requirements: [TASKS.md](TASKS.md).

## Stack

- Backend: Node.js, Express, TypeScript; in-memory storage
- Frontend: React, Vite, TypeScript (`client/`)
- Tests: Jest, Supertest; coverage above 85% is measured for the backend only
- Linting and formatting: ESLint, Prettier

## Commands

Run from `homework-2/`:

- `npm install`: install dependencies
- `npm run dev`: start the API with reload on port 3000 (`PORT` overrides it)
- `npm run build` / `npm start`: compile to `dist/` and run the compiled API
- `npm test` / `npm run test:coverage`: run Jest; coverage fails below 85%
- `npm run typecheck`, `npm run lint`, `npm run format`: tsc, ESLint, Prettier

Run from `homework-2/client/` (separate package; start the API first):

- `npm install`, then `npm run dev`: UI on port 5173, `/tickets` proxied to port 3000
- `npm run typecheck`, `npm run lint`, `npm run build`, `npx prettier --check .`

## Project structure

- `src/app.ts`: `createApp()` without `listen`, used by Supertest; `src/server.ts` starts the server
- `src/routes/` → `src/services/` → `src/repositories/` (in-memory)
- `src/models/ticket.ts`: ticket types and enum values
- `src/errors/`: `HttpError`, the 404 handler and the error handler; every error response is `{ "error": { "code", "message", "details?" } }`
- `tests/`: `test_<name>.test.ts`; sample files in `tests/fixtures/`
- `client/`: React front-end with its own `package.json`; it imports `src/models/ticket.ts`, which must stay free of dependencies

## Language

Code, README, HOWTORUN, other documents and PR text are written in English.

## Code style

- Write the simplest code that satisfies `TASKS.md`.
- Use clear names. Do not add comments that repeat the code.
- Keep the layers separate: routes → services → repository.
- Validate input at the boundary.
- Do not swallow errors.
- Do not duplicate code.
- Use TypeScript strict mode. Do not use `any`.
- Use libraries to parse CSV and XML.
- Run the available checks before reporting a task as done.
