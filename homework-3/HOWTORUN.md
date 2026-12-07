# How to Read and Verify Homework 3

This homework is a specification package. There is no code, so there is nothing to build or run.

## Environment Setup

No installation and no environment variables. A Markdown viewer that renders Mermaid is enough: GitHub does this out of the box.

## Reading Order

| # | File | What to look for |
|---|------|------------------|
| 1 | [README.md](README.md) | Summary, rationale, best practices, AI usage |
| 2 | [specification.md](specification.md) | Start with "At a glance", then §1 to §10 |
| 3 | [agents.md](agents.md) | How a coding agent should work within the specification |
| 4 | [.claude/CLAUDE.md](.claude/CLAUDE.md) | Naming, code patterns, prohibitions |

[TASKS.md](TASKS.md) is the assignment. Section numbers (§) in all files refer to `specification.md`, except where a file name is given.

## Diagrams

All diagrams are Mermaid blocks in `specification.md`. Open the file on GitHub to see them rendered.

| Diagram | Section |
|---------|---------|
| Main actions | At a glance |
| Card state model | §4 |
| Will a payment go through? | §4 |
| Freeze flow with an in-flight authorization | §4 |
| System context | §7 |

## Testing Guide

Manual verification of the documents:

1. **Traceability.** In "At a glance", pick an objective. Its tasks in §10 must name it in `Serves:`, and §9 must have a row for it.
2. **Edge cases.** Pick a row in §8 (E1 to E27). It must have a user-visible result and an audit effect.
3. **Deliverables.** Compare the files with the "Deliverables" section of `TASKS.md`.
4. **Evidence.** The screenshots linked from `README.md` are in [docs/screenshots/](docs/screenshots/).

Quick counts, run from `homework-3/`:

```bash
grep -c '^| E[0-9]' specification.md       # 27 edge cases
grep -c '^### T-' specification.md         # 13 tasks
grep -c '^\*\*Serves:\*\*' specification.md  # 13, one per task
grep -c '^```mermaid' specification.md     # 5 diagrams
```
