# Homework 3: Specification-Driven Design

> **Student Name**: Natalia Nesterchuk
> **Date Submitted**: 2026-12-07
> **AI Tools Used**: Claude Code (Claude Opus 5.5 and Claude Sonnet 5.5), GitHub Spec Kit (trial run)

## Task Summary

A specification package for a virtual card lifecycle service: create, freeze and unfreeze, set limits and view transactions, for cardholders and for ops/compliance staff. Documents only, no code.

- [specification.md](specification.md): objectives MO-1 to MO-5, requirements, 27 edge cases, verification matrix, tasks T-01 to T-13.
- [agents.md](agents.md): stack, domain, testing and security rules for a coding agent.
- [.claude/CLAUDE.md](.claude/CLAUDE.md): naming, code patterns and prohibitions; it imports `agents.md`.
- [HOWTORUN.md](HOWTORUN.md): reading order and how to verify the documents.

## Rationale

- **Layered and traceable.** Every task names the objective it serves, and the "At a glance" table links objectives to tasks, edge cases and verification, so gaps are visible.
- **Processor confirmation is explicit.** A freeze or a limit change depends on an external system, so the spec has pending states and never shows `FROZEN` before the processor confirms.
- **Tables over prose.** States, errors and edge cases are easier to check and harder to misread this way.
- **One source of truth.** Behaviour and numbers live in the specification; `agents.md` and the editor rules refer to it instead of repeating it.
- **Performance targets** are assumed, not measured, and each has a reason. They start from what the user waits for: a freeze after losing a card (p95 2 s), a mobile screen (reads p95 300 ms). Freeze is a safety control, so its availability target is stricter (99.95% against 99.9%).
- **Verification depth** follows risk. Each objective has tests by level, fixtures or reconciliation, and manual review where needed. Freeze gets the most: stale and duplicate messages, a daily reconciliation and a 60 s drift check, because a failure there lets money leave a card the user believes is blocked.

## Industry Best Practices

| Practice | Where it appears |
|----------|------------------|
| PCI DSS scope reduction: no PAN or CVV in the service | specification §5 Security and privacy, T-01; agents.md §6 |
| Data minimisation (GDPR) | specification §5 Privacy, T-10 |
| Least privilege and ownership checks | specification §2, T-09 |
| Second approver to lift an ops freeze | specification §4, E6, T-10 |
| Append-only, hash-chained audit, including rejected attempts | specification §5 Audit, §6 Audit record, T-04 |
| Idempotent writes and optimistic concurrency | specification §6, E8, E12, T-03 |
| Signed and deduplicated webhooks | specification §6 Processor webhooks, E25, E26, T-06 |
| Money as integer minor units with ISO 4217 currency | specification §6 Money, T-02 |
| Fail-safe behaviour on errors and unknown cases | agents.md §2 and §7; specification E4, E18, E21, E27 |
| Reconciliation and drift detection | specification §5 Reliability, §9, T-12, T-13 |
| No sensitive data in logs; closed list of reason codes | specification §6 Logging and reason codes, E7 |
| Rate limiting and fraud signal without auto-block | specification §5 Limits, E16, T-11 |

## AI Usage

**Plan and my corrections.** Claude Code proposed a plan for the specification. I approved it with corrections: a payment authorization arriving during a freeze (E3); a card frozen by ops cannot be unfrozen by the user (E5); no `FROZEN` before the processor confirms, with a defined start for the 2 s target (§4, §5); a new limit below the amount already spent (E10); and who moves a card to `CLOSED` (§4).

**Spec Kit trial run.** I ran Spec Kit on the freeze/unfreeze feature in a separate sandbox and used the result to check my specification. It exposed five gaps, all then fixed:

1. One `frozenBy` field let an ops freeze overwrite the user's freeze; replaced by independent `userFreeze` and `opsFreeze`.
2. A rollback could erase the audit record of a rejected attempt; such records now use their own transaction.
3. There was no transition for a freeze during `UNFREEZE_PENDING` (E21).
4. Nothing checked that a frozen card stayed frozen at the processor; added the 60 s check (E23, E24, T-13).
5. Reason codes had no closed list and raw URLs could be logged; added the list and route-template logging.

**What I checked and decided myself.**

- Viewed the diagrams in mermaid.live and had the tangled one simplified.
- Asked for a more readable specification with an overview and diagrams.
- Answered the clarification questions in the Spec Kit run: only the owner releases their freeze; freeze stays available during an audit log outage; drift from the processor is corrected.
  The audit log outage decision applied only to the Spec Kit trial run and was not carried into the specification, because in this design the audit record is written to the same PostgreSQL database, in the same transaction as the change.

## Screenshots

- [Plan for the specification](docs/screenshots/ai_plan.png)
- [My corrections and the result](docs/screenshots/ai_correction.png)
- [Spec Kit analysis report](docs/screenshots/speckit.png)
- [Five gaps and the fixes](docs/screenshots/speckit_gaps.png)
- [Webhook fixes and consistency check](docs/screenshots/ai_traceability.png)
