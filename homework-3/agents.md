# Agent Guidelines: Virtual Card Lifecycle Service

Guidance for any AI coding agent working on this service. `specification.md` is the source of truth for behaviour, numbers, error codes and tasks; this file says how to work within it. If the two disagree, follow the specification and report the conflict.

## 1. Assumed Tech Stack

The specification fixes TypeScript, PostgreSQL 16, OIDC and an event bus. The rest is assumed.

| Concern | Choice |
|---------|--------|
| Runtime and language | Node.js 22 LTS, TypeScript in `strict` mode |
| HTTP | Fastify, with a JSON schema on every route |
| Database access | `pg` with parameterised SQL; plain SQL migrations in `db/migrations/` |
| Boundary validation | Zod for requests, webhooks and bus events |
| Tests | Vitest; Testcontainers for PostgreSQL; k6 for load |
| Quality gates | `tsc --noEmit`, ESLint, Prettier |

## 2. Domain Rules

These are banking invariants. A change that breaks one is wrong even if its tests pass.

1. **The processor is the authority on card behaviour.** Show a state or limit as effective only after the processor confirms it (§4, MO-3).
2. **Fail safe.** When in doubt, a card stays blocked. Nothing unfreezes a card as a side effect of an error, retry, timeout or late message.
3. **Every state change is attributable.** It has an actor, a role, a `requestId` and an audit record. System actions are no exception.
4. **Writes are idempotent.** This covers HTTP requests, processor webhooks, bus events and jobs: delivering the same input twice has one effect.
5. **Audit history is never rewritten.** Correct a mistake with a new record.
6. **Money is exact** and always travels with its currency (§6).
7. **Access follows the role matrix** (§2). Do not widen a role to make a task or a test easier.
8. **Scope is closed.** Do not add card closure, disputes, KYC, physical cards or authorization decisions (§1).

## 3. Code Style

- Keep domain logic pure. I/O lives in use cases and adapters, and dependencies (database, processor client, clock, ID generator) are passed in.
- Expected failures are typed results that map to a §6 error code. Exceptions are for bugs and infrastructure faults.
- Small functions with early returns. Comments explain why, and cite the spec (`E18`, `§4`) where a rule is not obvious.
- Reuse the helpers in `src/domain/` and the middleware before writing new ones.

## 4. Working on a Task

1. Read the task in §10, the objectives it serves and the edge cases it cites.
2. Write tests from its acceptance criteria first, then the code.
3. Touch only the files the task names. If another file must change, say why.
4. Report which acceptance items pass, which do not, and which could not be checked.

## 5. Testing and Verification

| Level | Expectation |
|-------|-------------|
| Unit | State machine, money, limits, hash chain. No I/O. |
| Integration | Real PostgreSQL, processor stub. Cover success, timeout, no ack, duplicate and out-of-order delivery. |
| E2E | The flows listed per objective in §9. |
| Load | The latency targets in §5 of the specification. |

- A task is done when its acceptance criteria and its §9 row are covered, and type check, lint and tests pass.
- Test concurrency with real parallel transactions, not mocks.
- Control time with an injected clock. No sleeps in tests.
- Fixtures are synthetic: no production data and no PAN-like digit sequences.
- Never claim a check passed if it was not run. Never weaken or skip a test to get a pass.

## 6. Security and Compliance

- **PAN and CVV are out of bounds.** Do not add a field, log, trace, event, fixture or error message that could hold them. A task that seems to need them is a stop-and-ask.
- Treat vault tokens and access tokens as secrets. Read secrets from the environment, or from the secret manager where the specification says so (§6); never commit them.
- Logs, traces and metric labels follow the allow-list in §6. Add fields deliberately, never by serialising a whole object.
- Authorize on every request, on the server, by role and by ownership. Client-supplied user IDs and roles are never trusted. Processor webhooks are verified by signature instead (§6).
- Collect and return the minimum personal data (§5 Privacy). Do not introduce free-text fields on ops actions.
- Changes to audit, authorization, freeze logic or retention need human review. Flag them in the summary.

## 7. Edge-Case Behaviour

The table in §8 (E1–E27) is binding: both the user-visible result and the audit effect must match.

When a case is **not** in the table:

1. Choose the option that keeps the card blocked and changes the least.
2. Reject with an existing §6 error code rather than guessing the caller's intent.
3. Audit the attempt if it tried to change state.
4. Raise it as an open question and propose a new row. Do not invent a new state, error code or limit silently.

Assume that any external call can time out after it succeeded, any message can arrive twice or late, and any screen can be stale.
