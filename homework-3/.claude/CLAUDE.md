# AI Rules for This Project

Stack, domain, testing and security rules are in the file imported below. This file adds only naming, code patterns and prohibitions.

@../agents.md

## Naming

| Item | Convention | Example |
|------|------------|---------|
| Source files | `camelCase.ts`, using the paths in specification §7 | `freezeCard.ts` |
| Test files | `<source>.test.ts` under `tests/<level>/` | `tests/unit/card.test.ts` |
| Test names | Start with the edge case or task ID | `E18: ignores a stale ack` |
| Types | `PascalCase`, no `I` prefix | `AuditRecord` |
| Functions | Verb first; use the names given in the task | `requestFreeze` |
| Booleans | State or `is` / `has` | `userFreeze`, `isStale` |
| Money values | `Minor` suffix | `spentAtChangeMinor` |
| Timestamps | `At` suffix | `processorDecidedAt` |
| Statuses, error codes, audit actions | `SCREAMING_SNAKE` string unions | `FREEZE_PENDING` |
| SQL tables and columns | `snake_case`, tables plural | `card_limits.card_id` |
| Metrics | `snake_case` with a unit or `_total` | `freeze_drift_total` |
| Migrations | `NNN_name.sql`, numbered as in the tasks | `003_audit_log.sql` |

## Patterns

- Change card status or holds only through `transition()`.
- Order of a write path: validate, authorize, check idempotency and rate limit, load, check version, apply the transition, persist with the audit record, then call the processor. Create is the exception: it calls the processor before persisting (E15).
- Never hold a database transaction open across a network call.
- Guard updates with the version in the `WHERE` clause and treat zero rows as a conflict.
- Handle unions with an exhaustive `switch` ending in a `never` check.
- Parse external input into domain types at the boundary; inside, pass only those types.

## Do Not

- Use `any`, non-null `!`, `@ts-ignore` or a cast on external input.
- Use `console.*`; use the project logger.
- Call `new Date()` or `Date.now()` in domain or use-case code.
- Build SQL by string concatenation or interpolation.
- Catch an error and continue without handling or rethrowing it.
- Add a dependency, edit an applied migration, or change `specification.md` without asking.
- Leave stubs or `TODO`s in a task reported as done.
