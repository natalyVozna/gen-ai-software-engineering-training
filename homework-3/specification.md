# Virtual Card Lifecycle Specification

> Ingest this file, implement the Low-Level Tasks in order, and produce code that satisfies the High- and Mid-Level Objectives.
> Every number marked *assumed* is a design target, not a measured value. Rules for the coding agent live in `agents.md`.

## At a glance

- Cardholders create virtual cards, freeze and unfreeze them, set spending limits and view transactions.
- A freeze or a new limit counts only after the card processor confirms it.
- The cardholder and ops each have their own freeze. The card stays frozen while either one is active.
- Every change, and every failed attempt, is written to an audit log that cannot be edited.
- The service never stores the full card number (PAN) or CVV.

### Main actions

```mermaid
flowchart LR
    U[Cardholder] -- create, freeze, limits, view --> S[Card service]
    O[Ops agent] -- ops freeze, release --> S
    R[Compliance reviewer] -- approve release, read audit --> S
    S -- apply changes --> P[Card processor]
    S -- record changes --> A[(Audit log)]
```

### Traceability

| Objective | Tasks | Edge cases | Verification (details in §9) |
|-----------|-------|------------|------------------------------|
| MO-1 Card creation | T-01, T-03, T-05, T-09 | E12, E14, E15 | Processor stub tests, PAN storage check |
| MO-2 Freeze / unfreeze | T-01, T-03, T-06, T-09, T-10, T-11, T-12, T-13 | E2–E6, E11, E16–E27 | State tests, daily freeze reconciliation |
| MO-3 Spending limits | T-01, T-02, T-03, T-07, T-09, T-12 | E8–E12, E17, E25, E26 | Limit tests, daily limit reconciliation |
| MO-4 Transaction view | T-02, T-08, T-09 | E1, E3, E13 | Feed fixture, totals match the processor |
| MO-5 Audit and ops view | T-04, T-09, T-10, T-11, T-12, T-13 | E7, E13, E16 | Hash-chain job, compliance sampling |

## 1. High-Level Objective

Cardholders manage their own virtual cards in a self-service app. They can create, freeze, unfreeze, limit and inspect them. Every change takes effect at the card processor. Every change leaves an immutable audit record that ops and compliance staff can review.

**Scope boundary:** this spec covers the card-management service for the cardholder app and its ops/compliance view.

**Out of scope:** physical cards, KYC/onboarding, dispute handling, card closure, and authorization logic inside the processor.

## 2. Stakeholders and Roles

| Role | Who | Can do | Cannot do |
|------|-----|--------|-----------|
| `CARDHOLDER` | End user, authenticated | Create cards.<br>Set and release their own freeze.<br>Set limits.<br>View own transactions. | See other users' cards.<br>Release an ops freeze. |
| `OPS_AGENT` | Internal support/fraud ops | View any card (masked).<br>Set and release the ops freeze, with a reason code.<br>View transactions. | Create cards.<br>Change limits.<br>See the full PAN.<br>Release a cardholder's freeze. |
| `COMPLIANCE_REVIEWER` | Internal compliance | Read and export the audit log.<br>Approve release of an ops freeze (second approver). | Change card state or limits. |

## 3. Mid-Level Objectives

Each objective lists what you can observe when it is met.

| ID | Objective | Observable outcome when met |
|----|-----------|-----------------------------|
| MO-1 | Card creation | A cardholder with fewer than 5 non-closed cards gets a new `ACTIVE` card in one request.<br>The PAN is stored only in the token vault.<br>The app shows only `last4` and expiry. |
| MO-2 | Freeze / unfreeze | A freeze request moves the card to `FREEZE_PENDING` immediately.<br>The card becomes `FROZEN` only after the processor confirms.<br>Authorizations the processor decides after that confirmation are declined.<br>The cardholder's freeze and the ops freeze are independent.<br>The card stays frozen while at least one is active.<br>Only ops, with a second approver, can lift an ops freeze. |
| MO-3 | Spending limits | Cardholders set per-transaction, daily and monthly limits within product caps.<br>Limits take effect once the processor confirms.<br>Authorizations above the remaining limit are declined. |
| MO-4 | Transaction view | A cardholder sees their card's transactions, newest first.<br>The list is paginated and filterable.<br>Amounts and statuses match the processor feed. |
| MO-5 | Audit and ops/compliance view | Every state-changing action produces one append-only audit record.<br>So does every failed attempt at one.<br>Ops and compliance can search and export these records without seeing sensitive card data. |

## 4. Card State Model

### Transitions

| From | Event | To | Who may trigger |
|------|-------|----|-----------------|
| — | Create succeeded at processor | `ACTIVE` | `CARDHOLDER` |
| `ACTIVE` | Freeze accepted (sets the caller's hold) | `FREEZE_PENDING` | `CARDHOLDER`, `OPS_AGENT` |
| `FREEZE_PENDING` | Processor ack | `FROZEN` | system |
| `FREEZE_PENDING`, `FROZEN` | Freeze accepted for the other hold | unchanged | `CARDHOLDER`, `OPS_AGENT` |
| `FREEZE_PENDING`, `FROZEN` | One of two holds released | unchanged | owner of that hold (ops also needs `COMPLIANCE_REVIEWER`) |
| `FREEZE_PENDING` | Release of the only hold | rejected, unchanged (E27) | nobody until the processor ack |
| `FROZEN` | Last hold released | `UNFREEZE_PENDING` | `CARDHOLDER` (`userFreeze`), `OPS_AGENT` + `COMPLIANCE_REVIEWER` (`opsFreeze`) |
| `UNFREEZE_PENDING` | Freeze accepted (overrides the unfreeze) | `FREEZE_PENDING` | `CARDHOLDER`, `OPS_AGENT` |
| `FROZEN` | Processor reports the card active | `FREEZE_PENDING` | system (60 s check) |
| `UNFREEZE_PENDING` | Processor ack | `ACTIVE` | system |
| any non-closed | `card.closed` event from the Card Closure process | `CLOSED` (terminal) | external, out of scope |

### Rules

**Two holds.** A card has two independent holds, `userFreeze` and `opsFreeze`.
- Each is set and released only by its own side.
- The card is frozen while at least one is active.
- Only releasing the last one calls the processor to unfreeze.
- The last one can be released only from `FROZEN`, not while the freeze is still pending (E27).

**Freeze wins over a pending unfreeze.**
- The new freeze gets its own `requestId`.
- Retries of the unfreeze stop.
- A late unfreeze ack is ignored (E18).

**Users see pending states.**
- `FREEZE_PENDING` is shown as "Freezing… your card may still work for a few seconds".
- The app never shows `FROZEN` before the processor ack.
- `UNFREEZE_PENDING` is shown as "Unfreezing…". The card stays blocked at the processor until that ack.

**Closed cards.**
- This service never starts a closure.
- An external Card Closure process (account lifecycle, owned by ops) emits `card.closed`.
- This service records it, audits it and rejects every later action on that card.

```mermaid
stateDiagram-v2
    [*] --> ACTIVE : create succeeded at processor
    ACTIVE --> FREEZE_PENDING : freeze accepted
    FREEZE_PENDING --> FROZEN : processor ack
    FROZEN --> UNFREEZE_PENDING : last hold released
    UNFREEZE_PENDING --> FREEZE_PENDING : freeze accepted
    FROZEN --> FREEZE_PENDING : processor reports active
    UNFREEZE_PENDING --> ACTIVE : processor ack
    ACTIVE --> CLOSED : card.closed
    FREEZE_PENDING --> CLOSED : card.closed
    FROZEN --> CLOSED : card.closed
    UNFREEZE_PENDING --> CLOSED : card.closed
    CLOSED --> [*]
```

### Will a payment go through?

The processor makes this decision, not this service. The diagram applies to a card that is not closed.

```mermaid
flowchart TD
    P[Payment request] --> F{Card frozen at the processor?}
    F -- yes --> D1[Declined: frozen]
    F -- no --> L{Over the remaining limit?}
    L -- yes --> D2[Declined: over limit]
    L -- no --> OK[Approved]
```

"Frozen at the processor" starts at the freeze ack and ends at the unfreeze ack. A payment decided while the card is still `FREEZE_PENDING` and before the ack can be approved (E3).

### Freeze flow with an in-flight authorization (E3, E4)

```mermaid
sequenceDiagram
    actor U as Cardholder
    participant S as Card service
    participant DB as PostgreSQL
    participant P as Card processor

    U->>S: Freeze request (Idempotency-Key, If-Match)
    S->>DB: Persist FREEZE_PENDING and audit record
    S-->>U: 202 "Freezing…" (T0)
    S->>P: setCardStatus
    Note over P: Authorization decided before the freeze ack is approved
    alt Processor acks
        P->>S: POST /webhooks/processor (signed, with eventId)
        Note over S: Verify signature, skip a known eventId
        S->>DB: Persist FROZEN (T1)
        Note over P: Later authorizations are declined with CARD_FROZEN
    else No ack
        S->>P: Retries per §6
        Note over S,DB: Card stays FREEZE_PENDING, ops alert at 30 s
    end
```

## 5. Non-Functional and Policy Requirements

All targets in this section are *assumed*.

### Speed

| Area | Requirement | Why this target |
|------|-------------|-----------------|
| Freeze/unfreeze propagation | p95 ≤ 2 s, p99 ≤ 5 s.<br>The clock starts at **T0**: the API persists `FREEZE_PENDING` and returns `202`.<br>It stops at **T1**: the processor ack is persisted. | A user who has lost a card expects a near-instant effect.<br>2 s covers one processor round trip plus retries.<br>Time before validation is client or network time, so it is not counted. |
| Limit propagation | Same as freeze: p95 ≤ 2 s from `202` to processor ack. | Same path and same user expectation. |
| Read latency | `GET` card / transactions: p95 ≤ 300 ms, p99 ≤ 800 ms at 200 RPS. | A mobile screen should render in under 1 s. |
| Write latency (sync part) | Freeze, unfreeze, limits: p95 ≤ 500 ms until `202`.<br>Create: p95 ≤ 1.5 s. | Create calls the processor synchronously, because it must return a usable card. |
| Read-after-write | The same user sees the new card state ≤ 1 s after `202`.<br>A processor transaction appears in the list ≤ 5 s after the processor event. | Users check the result right after acting.<br>The feed is event-driven. |

### Reliability

| Area | Requirement | Why this target |
|------|-------------|-----------------|
| Availability | Freeze/unfreeze path: 99.95% monthly.<br>All other endpoints: 99.9%. | Freeze is a safety control, so it gets the stricter target. |
| Freeze drift check | Every `FROZEN` card is compared with the processor status every 60 s.<br>If the processor reports it active, the freeze is re-sent and ops is alerted. | An ack proves the freeze was applied once, not that it still holds. |
| Idempotency | `Idempotency-Key` is required on every `POST`/`PATCH` from the app and the ops view.<br>Keys are kept for 24 h.<br>Processor webhooks use event ID deduplication instead (§6). | Mobile retries must not create a second card or a duplicate audit entry. |

### Limits and abuse protection

| Area | Requirement | Why this target |
|------|-------------|-----------------|
| Rate limits | 10 state-changing requests per card per minute.<br>60 reads per user per minute.<br>Over the limit: `429` with `Retry-After`. | Stops scripted toggling and protects the processor quota. |
| Fraud signal | ≥ 5 freeze/unfreeze cycles on one card within 10 min: flag for ops review.<br>No automatic block. | Rapid toggling is a known card-testing pattern.<br>Flagging avoids locking out genuine users. |
| Pagination | Cursor-based. Default 50, max 100 items.<br>Cardholders see 13 months of history. Ops see everything. | Bounded queries keep p95 stable.<br>13 months covers a full year of statements. |
| Card count | Max 5 non-`CLOSED` cards per cardholder. | Limits the exposure surface and abuse of virtual cards. |

### Security and privacy

| Area | Requirement | Why this target |
|------|-------------|-----------------|
| Card data | PAN and CVV never enter this service's DB, logs, events or traces.<br>Only the vault token and `last4` are stored. | PCI DSS scope reduction. |
| Transport and access | TLS 1.2+.<br>Users and staff authenticate with an OIDC access token.<br>Authorization is checked on every request.<br>The processor webhook is authenticated by signature (§6). | Only verified callers may change a card. |
| Privacy | Ops views show `last4`, card ID and user ID only.<br>Exports exclude names and addresses unless compliance requests them with a ticket ID. | GDPR data minimisation. |

### Audit and observability

| Area | Requirement | Why this target |
|------|-------------|-----------------|
| Audit writes | Append-only.<br>Written in the same DB transaction as the state change (outbox).<br>A rejected or failed attempt is written in its own transaction. A rollback of the action cannot remove it. | No change without a record. |
| Audit retention and integrity | Retained 7 years.<br>Records form a SHA-256 hash chain per card, or per actor when no card exists. | Financial record-keeping and tamper evidence. |
| Metrics | Request latency per endpoint, `freeze_propagation_seconds`, processor error rate, pending-state age, `freeze_drift_total`. | Makes every target in this section measurable. |
| Alerts | Any card pending > 30 s.<br>Any freeze drift.<br>A drift check run not completed within 60 s. | Ops must act on a safety control that fails. |

## 6. Implementation Notes

### Money and limits

- Amounts are integer minor units (`amountMinor: bigint`) plus an ISO 4217 `currency`. No floats anywhere.
- Only the client formats amounts for display.
- A card's currency is fixed at creation.
- Limits follow `perTransaction ≤ daily ≤ monthly`. Each is ≥ 100 minor units.
- *Assumed* product caps per currency: 5,000.00 per transaction, 10,000.00 daily, 50,000.00 monthly.
- Periods are the UTC calendar day and month, because the processor reconciles in UTC.
- The app shows the reset time in the user's local time.

### IDs and time

- IDs are prefixed UUIDv7 values: `card_…`, `txn_…`, `aud_…`, `req_…`. Never sequential, never derived from the PAN.
- Times are stored and returned as UTC ISO 8601 with milliseconds.
- Processor timestamps are kept separately (`processorDecidedAt`). Local time never overwrites them.

### Idempotency and concurrency

- An idempotency key is scoped to user + endpoint. It stores a hash of the request plus the response.
- Same key, same body: replay the stored response.
- Same key, different body: `422 IDEMPOTENCY_KEY_REUSED`.
- Every card has a `version`. Writes require `If-Match: <version>`. A mismatch returns `409 VERSION_CONFLICT`.

### Processor calls

- At most 3 attempts, with backoff of 0.5 s, 1 s and 2 s.
- Each call has a 2 s timeout.
- When the attempts run out, the card stays pending. A retry worker continues every 10 s. Ops is alerted at 30 s.
- Processor acks are matched by `requestId`. Stale acks are ignored.
- A freeze accepted during `UNFREEZE_PENDING` cancels the remaining unfreeze attempts.

### Processor webhooks

`POST /webhooks/processor` does not use an OIDC token or an `Idempotency-Key`.

**Signature check** (*assumed* scheme):
- The processor sends `X-Processor-Timestamp` and `X-Processor-Signature`.
- The signature is HMAC-SHA256 of `<timestamp>.<raw body>` with a shared secret.
- Verify it on the raw bytes, before parsing the body. Compare in constant time.
- Reject a timestamp more than 5 min from server time.
- The secret comes from the secret manager. Two secrets may be active during rotation.
- A missing, wrong or expired signature returns `401 UNAUTHENTICATED`. Nothing changes. The attempt goes to the security log.

**Deduplication:**
- Every event carries a processor `eventId`.
- The `eventId` is stored in `processor_events`, in the same DB transaction as its effect.
- A known `eventId` returns `200` with no effect and no new audit record.
- Event IDs are kept for 7 days (*assumed* to exceed the processor's redelivery window).
- Deduplication does not replace the `requestId` check: a new event for an old request is still stale (E18).

### Errors

Format: `{ "code": "SCREAMING_SNAKE", "message": "human text", "correlationId": "req_…" }`

| Status | Codes |
|--------|-------|
| 400 | `VALIDATION_ERROR` |
| 401 | `UNAUTHENTICATED` |
| 403 | `FORBIDDEN` (role) |
| 404 | `NOT_FOUND` (also for another user's card) |
| 409 | `VERSION_CONFLICT`, `INVALID_STATE`, `CARD_FROZEN_BY_OPS` |
| 422 | `IDEMPOTENCY_KEY_REUSED`, `CARD_LIMIT_REACHED`, `LIMIT_ABOVE_CAP` |
| 429 | `RATE_LIMITED` |
| 503 | `PROCESSOR_UNAVAILABLE` |

### Freeze holds and reason codes

- The card schema and responses carry `userFreeze: boolean` and `opsFreeze: boolean` next to `status`.
- Either one is true exactly when `status` is `FREEZE_PENDING` or `FROZEN`. `CLOSED` keeps the last values.
- Ops `reasonCode` (*assumed* list) is one of `SUSPECTED_FRAUD`, `LOST_OR_STOLEN`, `CUSTOMER_REQUEST`, `COMPLIANCE_HOLD`, `RESOLVED`, `APPLIED_IN_ERROR`.
- There is no free-text reason or note field.
- A missing or unknown value returns `400 VALIDATION_ERROR`. The rejected value is not stored or logged.

### Logging

- Structured JSON with `correlationId`, `userId`, `cardId` and `last4`.
- Log the route template (`/cards/{id}/limits`), never the raw URL or query string. The same applies to traces and metric labels.
- Unmatched routes are logged as `UNMATCHED`.
- Never log a PAN, CVV, vault token, access token, webhook secret or full request body.

### Audit record

`{ id, cardId?, actorId, actorRole, action, outcome, reasonCode?, errorCode?, before?, after?, requestId, createdAt, prevHash, hash }`

- `before` / `after` include `status`, `userFreeze` and `opsFreeze`.
- Audit every rejected or failed state-changing attempt by an authenticated actor (`outcome = REJECTED` or `FAILED`). This includes `400`, `403`, `404`, `409`, `422` and `429`.
- `401` requests have no verified actor. They go to the security log instead.

## 7. Context

```mermaid
flowchart LR
    App[Cardholder app] --> Service[Card management service]
    Ops[Ops / compliance view] --> Service
    OIDC[OIDC identity provider] -. access tokens .-> App
    OIDC -. access tokens .-> Ops
    Service -- issueCard, setCardStatus, getCardStatus, setLimits --> Processor[Card processor]
    Processor -- signed acks via webhook --> Service
    Bus[Event bus] -- processor.transaction, card.closed --> Service
    Vault[Token vault: PAN, CVV] -- vaultToken --> Service
    Service --> DB[(PostgreSQL 16)]
```

### Beginning context (hypothetical, already exists)
- `src/integrations/processorClient.ts`: HTTP client for the card processor (`issueCard`, `setCardStatus`, `getCardStatus`, `setLimits`).
- The processor sends acks to webhook `POST /webhooks/processor`. It signs them with a shared secret and gives each event an `eventId`.
- The token vault service stores the PAN and CVV and returns `vaultToken`.
- An OIDC identity provider issues access tokens with `sub` and `roles`.
- PostgreSQL 16 holds a `users` table. No card tables exist yet.
- An event bus publishes `processor.transaction` and `card.closed` topics.

### Ending context (after all tasks)
- `src/domain/card.ts`, `money.ts`, `ids.ts`: model, state machine, money and ID helpers.
- `src/http/middleware/idempotency.ts`, `webhookSignature.ts`, `src/auth/authorize.ts`: cross-cutting middleware.
- `src/audit/auditWriter.ts`: outbox-based audit with a hash chain.
- `src/cards/createCard.ts`, `freezeCard.ts`, `limits.ts`, `transactions.ts`, `processorAckHandler.ts`: use cases.
- `src/ops/auditView.ts`: ops/compliance search, export and second-approver flow.
- `src/risk/rateLimit.ts`, `src/risk/freezeCycleDetector.ts`; `src/observability/metrics.ts`, `logger.ts`.
- `src/jobs/reconcile.ts`, `freezeDriftCheck.ts`: scheduled checks.
- `db/migrations/`: tables `cards`, `card_limits`, `card_transactions`, `audit_log`, `idempotency_keys`, `approvals`, `processor_events`.
- Tests under `tests/unit`, `tests/integration`, `tests/e2e`; fixtures under `tests/fixtures`.

## 8. Edge Cases and Failure Modes

| # | Case | User-visible result | Audit / compliance effect |
|---|------|---------------------|---------------------------|
| E1 | No transactions yet | Empty state "No transactions yet".<br>`200` with `items: []`. | None |
| E2 | Freeze by a side whose hold is already active (`FROZEN` / `FREEZE_PENDING`) | `200` with current state.<br>No new processor call. | `FREEZE` with `outcome = NO_OP` |
| E3 | **Authorization arrives while a freeze is in flight** | The processor decides each authorization.<br>If `processorDecidedAt` < freeze ack time, it is approved and listed as "Approved before freeze took effect".<br>Later ones are declined with `CARD_FROZEN`. | Both events are recorded with processor timestamps.<br>Reconciliation (T-12) fails if any approval has `processorDecidedAt` between a freeze ack and the next accepted unfreeze. |
| E4 | Processor never acks a freeze | Card stays `FREEZE_PENDING` with the "Freezing…" banner.<br>It is never shown as `FROZEN`. | Retries are audited.<br>An ops alert fires at 30 s and the card enters the ops queue. |
| E5 | **Cardholder tries to unfreeze a card held only by ops** | `409 CARD_FROZEN_BY_OPS`: "This card was frozen by our team. Contact support." | `UNFREEZE` with `outcome = REJECTED` |
| E6 | Ops unfreezes an ops freeze without a second approver | `202` with "Waiting for compliance approval".<br>State stays `FROZEN`.<br>After approval, the card unfreezes only if `userFreeze` is not active. | `UNFREEZE_REQUESTED`, then `APPROVED` / `DENIED` by `COMPLIANCE_REVIEWER` |
| E7 | Ops action with a missing or unknown reason code (including free text) | `400 VALIDATION_ERROR` | `REJECTED` attempt with the actor |
| E8 | Two concurrent limit updates (same `version`) | The first wins.<br>The second gets `409 VERSION_CONFLICT` and the app reloads. | One `SET_LIMITS` success, one `REJECTED` |
| E9 | Limit ≤ 0, wrong currency, above product cap, or `daily > monthly` | `400` / `422 LIMIT_ABOVE_CAP` with a field error | `REJECTED` attempt |
| E10 | **New limit lower than the amount already spent in the period** | Accepted.<br>Before confirming, the app warns: "You have spent X this period. New purchases will be declined until <reset time>."<br>Remaining shows 0.<br>Approved transactions are not reversed. | `SET_LIMITS` stores `spentAtChangeMinor` in `before` |
| E11 | Any action on a `CLOSED` card | `409 INVALID_STATE`: "This card is closed".<br>Transactions stay readable. | `REJECTED` attempt |
| E12 | Same `Idempotency-Key` with a different body | `422 IDEMPOTENCY_KEY_REUSED` | `REJECTED` attempt |
| E13 | Card ID belonging to another user | `404 NOT_FOUND` (no existence leak) | `REJECTED` attempt, flagged if > 3 in 1 min |
| E14 | A 6th card requested | `422 CARD_LIMIT_REACHED` | `REJECTED` attempt |
| E15 | Processor down during create | `503 PROCESSOR_UNAVAILABLE`.<br>No card is persisted.<br>A retry with the same key is safe. | `CREATE_CARD` with `outcome = FAILED` |
| E16 | ≥ 5 freeze/unfreeze cycles in 10 min | Requests keep working within the rate limit | `FRAUD_SIGNAL` record and an ops review queue item |
| E17 | Stale screen (old `version`) | `409 VERSION_CONFLICT`, the app refetches | `REJECTED` attempt |
| E18 | Processor ack for an older request arrives after a newer one | Ignored.<br>The state follows the latest `requestId`. | `STALE_ACK_IGNORED` |
| E19 | Cardholder releases their freeze while the ops freeze is active | `200`, card stays frozen: "Still frozen by our team. Contact support."<br>No processor call. | `UNFREEZE` success with holds in `before` / `after` |
| E20 | Ops freeze is released while the cardholder's freeze is active | Card stays frozen.<br>The cardholder can release their own freeze.<br>No processor call. | `APPROVED`, `UNFREEZE` success |
| E21 | Freeze during `UNFREEZE_PENDING` | `202`, "Freezing…".<br>The unfreeze is overridden. | `FREEZE` success.<br>A late unfreeze ack gives `STALE_ACK_IGNORED`. |
| E22 | Ops freezes again while release of the ops freeze awaits approval | `200`, card stays frozen.<br>The pending release is cancelled.<br>A later approval gets `409 INVALID_STATE`. | `FREEZE`, `UNFREEZE_REQUEST_CANCELLED` |
| E23 | The 60 s check finds a `FROZEN` card active at the processor | Card shows "Freezing…" until the new ack.<br>Freeze is re-sent. | `FREEZE_DRIFT_DETECTED` by system, ops alert |
| E24 | The 60 s check cannot read the processor status | No change to the card | No audit record.<br>Ops alert if the run does not complete within 60 s. |
| E25 | Webhook with a missing, wrong or expired signature | No change to the card.<br>The caller gets `401 UNAUTHENTICATED`. | No audit record (no verified actor).<br>Security log entry. |
| E26 | Processor delivers the same `eventId` again | No change.<br>The processor gets `200`. | No new audit record |
| E27 | Release of the only hold while the card is `FREEZE_PENDING` (including a compliance approval) | `409 INVALID_STATE`: "Your card is still freezing. Try again in a moment."<br>The hold stays, and a release request awaiting approval stays pending.<br>No processor call for the release. | `REJECTED` attempt |

## 9. Verification Matrix

| MO | Unit | Integration | E2E | Fixtures / reconciliation | Manual review |
|----|------|-------------|-----|---------------------------|---------------|
| MO-1 | Card-count rule.<br>PAN never in model. | Create against a processor stub: success, `503`, idempotent replay. | Create, then see `last4` in the list. | `users_with_4_cards.json`.<br>No column matching `\d{13,19}` exists in the DB. | PCI checklist: PAN storage locations |
| MO-2 | Every state transition.<br>All four `userFreeze` / `opsFreeze` combinations.<br>Signature check. | Pending → ack.<br>Missing ack → alert.<br>Stale ack.<br>Release of the only hold before the freeze ack is rejected.<br>Freeze during `UNFREEZE_PENDING` with a late unfreeze ack.<br>Drift check re-sends the freeze and alerts.<br>Bad signature changes nothing.<br>Duplicate `eventId` has one effect. | Freeze and see "Freezing…" then "Frozen".<br>User unfreeze of an ops freeze is refused.<br>With both holds, releasing one keeps the card frozen. | Daily job: approvals with `processorDecidedAt` between a freeze ack and the next accepted unfreeze = 0.<br>Processor stub that silently reactivates a frozen card. | Ops runbook dry run of E4 and E23 |
| MO-3 | Limit ordering and caps.<br>Spent > new limit. | Version conflict.<br>Processor ack. | Set limits and see the warning from E10. | Daily: our effective limits = processor limits for 100% of cards. | Product owner signs off on the caps |
| MO-4 | Cursor encoding, filters. | Feed event visible ≤ 5 s.<br>13-month window. | Scroll 3 pages, filter by status. | `txn_feed_250.json`.<br>Totals match the processor statement. | — |
| MO-5 | Hash chain, record shape. | One audit row per action, rolled back with the action.<br>One row for each rejected status in §6, kept after the rollback. | Ops search and export, compliance approval. | Hash-chain verify job over all cards: 0 breaks. | Quarterly compliance sample of 50 records |
| NFR | — | Load test: 200 RPS reads, 20 RPS writes within the §5 latency targets. | — | `freeze_propagation_seconds` p95 ≤ 2 s over 7 days. | Log scan for PAN-like patterns, raw URLs and query strings: 0 hits |

## 10. Low-Level Tasks

### T-01. Card model and state machine
**Serves:** MO-1, MO-2, MO-3
- **Prompt:** "Implement the Card entity and a pure state-machine function following §4 of specification.md."
- **File:** CREATE `src/domain/card.ts`, `db/migrations/001_cards.sql`
- **Function:** `transition(card, event, actor): Result<Card, DomainError>` (events include release of one hold and processor drift)
- **Details:**
  - States, `userFreeze` and `opsFreeze` from §4.
  - `version` increments on each change.
  - `CLOSED` is terminal.
- **Acceptance:**
  - [ ] Every row in the §4 table has a unit test.
  - [ ] Illegal transitions return `INVALID_STATE`, including any action on a `CLOSED` card (E11).
  - [ ] No PAN/CVV fields exist.

### T-02. Money and ID helpers
**Serves:** MO-3, MO-4
- **Prompt:** "Create money and ID utilities per §6."
- **File:** CREATE `src/domain/money.ts`, `src/domain/ids.ts`
- **Function:** `parseMinor`, `compareMoney`, `assertSameCurrency`, `newId(prefix)`
- **Details:** bigint minor units, ISO 4217 whitelist, UUIDv7 with prefix.
- **Acceptance:**
  - [ ] Floats are rejected.
  - [ ] Currency mismatch throws.
  - [ ] IDs match `^(card|txn|aud|req)_[0-9a-f-]{36}$`.

### T-03. Idempotency middleware
**Serves:** MO-1, MO-2, MO-3
- **Prompt:** "Add idempotency middleware for all POST/PATCH routes called by the app and the ops view."
- **File:** CREATE `src/http/middleware/idempotency.ts`, `db/migrations/002_idempotency.sql`
- **Function:** `idempotency(options)`
- **Details:**
  - Scope is user + endpoint.
  - Stored request hash, 24 h TTL.
  - Replay and mismatch rules from §6.
  - Not applied to `POST /webhooks/processor`, which deduplicates by `eventId` (T-06).
- **Acceptance:**
  - [ ] A missing key returns `400`.
  - [ ] A replay returns a byte-identical response.
  - [ ] E12 returns `422`.
  - [ ] Concurrent duplicates create one card.
  - [ ] A webhook without `Idempotency-Key` is not rejected for it.

### T-04. Audit writer
**Serves:** MO-5
- **Prompt:** "Implement the append-only audit writer with a per-card hash chain."
- **File:** CREATE `src/audit/auditWriter.ts`, `db/migrations/003_audit_log.sql`
- **Function:** `writeAudit(tx, record)`, `writeRejectedAudit(record)`, `verifyChain(chainKey)`
- **Details:**
  - Successful changes are written in the caller's DB transaction.
  - Rejected and failed attempts are written in their own.
  - The DB role has no `UPDATE`/`DELETE` on `audit_log`.
  - Record shape from §6.
- **Acceptance:**
  - [ ] A rollback removes the audit row as well.
  - [ ] A tampered row makes `verifyChain` fail.
  - [ ] `REJECTED` attempts are written and survive the action's rollback.
  - [ ] A rejected create (no card) is chained per actor.

### T-05. Create card
**Serves:** MO-1
- **Prompt:** "Implement POST /cards per MO-1 and E14–E15."
- **File:** CREATE `src/cards/createCard.ts`
- **Function:** `createCard(userId, { currency }, idempotencyKey)`
- **Details:**
  - Count non-closed cards.
  - Call `processorClient.issueCard`.
  - Store `vaultToken`, `last4`, `expiry`.
  - Default limits are the product caps.
- **Acceptance:**
  - [ ] The 6th card returns `422`.
  - [ ] A processor failure persists nothing and returns `503`.
  - [ ] The response has no PAN.
  - [ ] p95 ≤ 1.5 s in the load test.

### T-06. Freeze / unfreeze with pending states
**Serves:** MO-2
- **Prompt:** "Implement freeze/unfreeze with pending states, signed processor ack handling and retries."
- **File:** CREATE `src/cards/freezeCard.ts`, `src/cards/processorAckHandler.ts`, `src/http/middleware/webhookSignature.ts`, `db/migrations/007_processor_events.sql`
- **Function:** `requestFreeze`, `requestUnfreeze`, `handleProcessorAck`, `verifyWebhookSignature`
- **Details:**
  - Persist the pending state and return `202` (T0).
  - Call the processor with the retry policy from §6.
  - Verify the webhook signature and deduplicate by `eventId` (§6) before applying an ack.
  - The ack sets the final state (T1).
  - Apply the hold rules and the freeze-overrides-unfreeze rule.
  - Cover E2, E3, E4, E5, E18–E21, E25–E27.
- **Acceptance:**
  - [ ] `FROZEN` is never set without an ack.
  - [ ] User unfreeze of an ops freeze returns `409 CARD_FROZEN_BY_OPS`.
  - [ ] A stale ack is ignored.
  - [ ] Releasing the only hold during `FREEZE_PENDING` returns `409 INVALID_STATE` and changes nothing (E27).
  - [ ] Releasing one of two holds makes no processor call and leaves the card frozen.
  - [ ] A freeze during `UNFREEZE_PENDING` returns `202` and ends in `FROZEN`, even if the unfreeze ack arrives late.
  - [ ] `freeze_propagation_seconds` is recorded from T0 to T1.
  - [ ] A wrong signature or a timestamp older than 5 min returns `401` and changes nothing.
  - [ ] The same `eventId` delivered twice, also in parallel, changes the card once.

### T-07. Set limits
**Serves:** MO-3
- **Prompt:** "Implement PATCH /cards/{id}/limits per §6 limits and E8–E10."
- **File:** CREATE `src/cards/limits.ts`, `db/migrations/004_card_limits.sql`
- **Function:** `setLimits(cardId, limits, version)`, `remaining(cardId, period)`
- **Details:**
  - Validate ordering and caps.
  - Check the `If-Match` version (E8, E17).
  - Keep `pendingLimits` until the processor ack.
  - Store `spentAtChangeMinor`.
- **Acceptance:**
  - [ ] `daily > monthly` returns `400`.
  - [ ] Above cap returns `422`.
  - [ ] A limit below spent is accepted and remaining = 0.
  - [ ] Concurrent updates give exactly one `409`.

### T-08. Transaction list
**Serves:** MO-4
- **Prompt:** "Implement GET /cards/{id}/transactions with cursor pagination and the feed consumer."
- **File:** CREATE `src/cards/transactions.ts`, `db/migrations/005_card_transactions.sql`
- **Function:** `listTransactions(cardId, { cursor, limit, status, from, to })`, `onProcessorTransaction(event)`
- **Details:**
  - Newest first. Default 50, max 100.
  - 13-month window for cardholders.
  - Keep `processorDecidedAt`.
  - Idempotent on processor event ID.
  - Mark E3 approvals.
- **Acceptance:**
  - [ ] `limit = 101` returns `400`.
  - [ ] An empty card returns `items: []` (E1).
  - [ ] A duplicate feed event is stored once.
  - [ ] p95 ≤ 300 ms at 200 RPS.

### T-09. Authorization and roles
**Serves:** MO-1, MO-2, MO-3, MO-4, MO-5
- **Prompt:** "Add role- and ownership-based authorization per §2."
- **File:** CREATE `src/auth/authorize.ts`
- **Function:** `authorize(actor, action, card?)`
- **Details:**
  - Role matrix from §2.
  - Another user's card returns `404` (E13).
  - Ops actions require a `reasonCode` from the §6 list.
- **Acceptance:**
  - [ ] A table-driven test covers every role × action pair.
  - [ ] E7 and E13 behave as specified.
  - [ ] Free text as `reasonCode` returns `400` and appears in no log or audit row.
  - [ ] `403` and `404` attempts are audited.

### T-10. Ops/compliance audit view and second approver
**Serves:** MO-5, MO-2
- **Prompt:** "Implement ops audit search/export and the compliance approval for unfreezing an ops freeze."
- **File:** CREATE `src/ops/auditView.ts`, `db/migrations/006_approvals.sql`
- **Function:** `searchAudit(filters)`, `exportAudit(filters, ticketId?)`, `requestOpsUnfreeze`, `decideApproval`
- **Details:**
  - Masked fields only (§5 Privacy).
  - CSV export ≤ 100,000 rows.
  - The approver must differ from the requester (E6).
  - A new ops freeze cancels a pending release (E22).
- **Acceptance:**
  - [ ] The export has no PAN, name or address without a `ticketId`.
  - [ ] Self-approval is refused.
  - [ ] Approval releases only `opsFreeze`, and calls the T-06 unfreeze only if no hold remains.
  - [ ] Approving a cancelled request returns `409`.
  - [ ] Approving the release of the only hold during `FREEZE_PENDING` returns `409` and keeps the request pending (E27).

### T-11. Rate limiting and fraud signal
**Serves:** MO-2, MO-5
- **Prompt:** "Add per-card and per-user rate limits and the freeze-cycle detector."
- **File:** CREATE `src/risk/rateLimit.ts`, `src/risk/freezeCycleDetector.ts`
- **Function:** `checkRateLimit(key, policy)`, `onFreezeStateChanged(cardId)`
- **Details:**
  - Limits from §5, with a sliding window.
  - E16 creates an ops queue item and does not block.
- **Acceptance:**
  - [ ] The 11th write in 1 min returns `429` with `Retry-After` and writes a `REJECTED` audit record.
  - [ ] 5 cycles in 10 min create exactly one `FRAUD_SIGNAL`.

### T-12. Observability and reconciliation jobs
**Serves:** MO-2, MO-3, MO-5
- **Prompt:** "Add metrics, alerts and the daily reconciliation jobs from §9."
- **File:** CREATE `src/observability/metrics.ts`, `src/observability/logger.ts`, `src/jobs/reconcile.ts`
- **Function:** `recordLatency`, `reconcileFreezeApprovals`, `reconcileLimits`, `verifyAllAuditChains`
- **Details:**
  - Metrics and alerts from §5.
  - The daily jobs report mismatches to the ops queue and never auto-fix. The only auto-fix is the freeze re-send in T-13.
  - Request logging uses route templates (§6).
- **Acceptance:**
  - [ ] A card pending > 30 s fires an alert in the integration test.
  - [ ] A seeded E3 violation is detected.
  - [ ] A seeded limit mismatch is detected.
  - [ ] The job runs in < 10 min for 1M cards (*assumed* volume).
  - [ ] A request to `/cards/{id}/transactions?status=…` logs the template with no query string.

### T-13. Freeze drift check
**Serves:** MO-2, MO-5
- **Prompt:** "Implement the 60 s comparison of frozen cards with the processor per §5 and E23–E24."
- **File:** CREATE `src/jobs/freezeDriftCheck.ts`
- **Function:** `checkFrozenCards()`
- **Details:**
  - Every 60 s, read `processorClient.getCardStatus` for each `FROZEN` card.
  - If active: in one transaction, move to `FREEZE_PENDING` with a new `requestId` and write the audit record.
  - Then re-send with the §6 retry policy and alert ops.
  - Skip the card if its `version` changed since it was read.
- **Acceptance:**
  - [ ] A silently reactivated card gets the freeze re-sent and one ops alert within 60 s.
  - [ ] An unfreeze accepted during the check is not overwritten.
  - [ ] A failed status read changes nothing.
  - [ ] A run over the frozen set completes within 60 s (*assumed* ≤ 50,000 frozen cards, within the processor quota).
