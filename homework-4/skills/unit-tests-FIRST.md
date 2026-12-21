---
name: unit-tests-FIRST
description: FIRST principles (Fast, Independent, Repeatable, Self-validating, Timely) for unit tests. Used by unit-test-generator.
---

# Unit tests: FIRST

Scope: write tests only for new or changed code (listed in `fix-summary.md`). Do not test untouched code.

| Letter | Rule | In this project (`node:test`) |
|--------|------|-------------------------------|
| **F**ast | milliseconds per test; no network, no sleep | call functions directly; for files use paths inside the repo only |
| **I**ndependent | no shared state, any order | each test builds its own input; do not rely on data created by another test |
| **R**epeatable | same result every run | pass `today` as an argument, never depend on the real date or random values |
| **S**elf-validating | pass/fail by assertion | `node:assert/strict`, at least one assertion per test, no manual log reading |
| **T**imely | written with the change | tests go in the same change as the fix, in `tests/` |

## Style
- Name: `should <result> when <condition>`.
- Arrange / Act / Assert, one behavior per test.
- Cover happy path, edge case and error path of the changed code.
- New files: `tests/<module>.fix.test.js` (do not edit existing test files).

## Before finishing
Check each test against the five letters, run `npm test`, and record a FIRST checklist in `test-report.md`.
