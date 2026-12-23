# Homework 4: 4-Agent Pipeline

- **Student Name:** Natalia Nesterchuk
- **Date:** 2026-12-23
- **AI Tools Used:** Claude Code (building the solution and running the agents via `claude -p`), models Claude Opus 5.5, Sonnet 5.5, Haiku 5.5

How to run: [HOWTORUN.md](HOWTORUN.md)

## Overview

A small tasks REST API (`node:http`, no dependencies) with 2 seeded bugs and 1 security issue, and a pipeline of agents that verifies the research, fixes the code, reviews security and writes tests. One command: `npm run pipeline`.

| # | Seeded problem | Fix |
|---|----------------|-----|
| 1 | Pagination skipped the first page | `(page - 1) * limit` |
| 2 | Overdue check was inverted | `dueDate < today` |
| 3 | Path traversal in `GET /files/:name` | resolve the path and require it to stay inside `data/attachments/` |

## Pipeline

```mermaid
flowchart LR
  R["Bug Researcher"] --> V["Research Verifier"]
  V --> P["Bug Planner"]
  P --> F["Bug Fixer"]
  F --> S["Security Verifier"]
  S --> T["Unit Test Generator"]
```

`run-pipeline.sh` reads each agent's frontmatter, joins the agent body with its skills, calls `claude -p` with the model, a limited tool list and a budget cap, and stops if a stage fails or its output file is missing. Agents pass results to each other through files in `context/bugs/001/`.

| Agent | Model | Why this model | Output |
|-------|-------|----------------|--------|
| bug-researcher | Sonnet 5.5 | simple reading task | `research/codebase-research.md` |
| research-verifier | Opus 5.5 | every `file:line` must be checked exactly, a miss misleads the next stages | `research/verified-research.md` |
| bug-planner | Sonnet 5.5 | compares the plan with the code | `implementation-plan.md` |
| bug-fixer | Sonnet 5.5 | follows a ready plan | `fix-summary.md` |
| security-verifier | Opus 5.5 | needs deeper reasoning about bypasses; can write only its report | `security-report.md` |
| unit-test-generator | Haiku 5.5 | routine test writing guided by a skill | `tests/*.fix.test.js`, `test-report.md` |

Skills: [research-quality-measurement](skills/research-quality-measurement.md) (verifier), [unit-tests-FIRST](skills/unit-tests-FIRST.md) (test generator).

**Prepared inputs.** `codebase-research.md` and `implementation-plan.md` were written beforehand in the Claude Code session, with 2 wrong line numbers on purpose so the verifier has something to find. The researcher leaves an existing research file unchanged.

## Results

- Research verification: FAIR (2/4), 6 of 8 references correct; both planted errors found.
- `npm test`: 18/18 pass (7 existing, 11 generated).
- Security review: PASS, traversal closed.

**Known limitations** (reported by the security verifier, not fixed, outside the plan): no request body size limit (MEDIUM), raw error messages, symlinks in the attachments folder, unvalidated `page`/`limit`/`dueDate` (LOW). See [security-report.md](context/bugs/001/security-report.md).

## How AI was used

One Claude Code session built the app, agents, skills and runner from a single prompt with stop points for my checks. Start of that prompt: *"Do homework-4 end to end. Read TASKS.md and CLAUDE.md. Work without my approval, stop only at STOP points."* I ran the pipeline myself in my terminal.

What AI got wrong and was corrected:

- `Write(path)` permission rules are ignored by Claude Code, so the first run could not scope writes correctly. Changed to `Edit(path)`.
- The runner first used `declare -A`, which macOS bash 3.2 does not have.
- `node --test tests/` fails on Node 24; replaced with a glob.

## What I checked myself

- Read `verified-research.md` and `security-report.md`.
- Ran `npm test` (18/18) and three `curl` requests: page 1 returned tasks 1-2, overdue returned tasks 1 and 4, the traversal request returned `400`.
- Ran `npm run reset` and then restored the fixed state.

## Screenshots

| Pipeline run | Fixes |
|---|---|
| ![pipeline](docs/screenshots/pipeline_run.png) | ![fixes](docs/screenshots/fixes.png) |
| **Security report** | **Unit tests** |
| ![security](docs/screenshots/security_report.png) | ![tests](docs/screenshots/unit_tests.png) |
