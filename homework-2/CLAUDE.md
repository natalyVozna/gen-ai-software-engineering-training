# Homework 2: Customer Support Ticket System

Requirements: [TASKS.md](TASKS.md).

## Stack

- Backend: Node.js, Express, TypeScript; in-memory storage
- Frontend: React, Vite, TypeScript (`client/`)
- Tests: Jest, Supertest; coverage above 85% is measured for the backend only
- Linting and formatting: ESLint, Prettier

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
