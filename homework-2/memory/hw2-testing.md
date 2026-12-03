---
name: hw2-testing
description: "HW2 test layout: 8 files with exact it() counts, no it.each, benchmark helper, coverage and commands"
metadata:
  node_type: memory
  type: project
---

`TASKS.md` lists the number of tests per file, and HW2 matches them exactly: `test_ticket_api` 11, `test_ticket_model` 9, `test_import_csv` 6, `test_import_json` 5, `test_import_xml` 5, `test_categorization` 10, `test_integration` 5, `test_performance` 5 (56 in total).

**Layout rules:**
- Similar cases are merged into one `it()` with a loop; `it.each` is not used because it inflates the count in the output.
- A loop asserts the case name together with the result (`expect([name, res.status]).toEqual([name, 400])`), so a failure names the case.
- Shared code is in `tests/helpers/` (`importFile`, `ticketPayload`, `benchmark`); sample data is in `tests/fixtures/`.
- `test_integration` imports the three sample files and runs the lifecycle; its fifth test is create with `?auto_classify=true` → `PUT` override → `DELETE` → `GET` 404.
- `test_performance` prints `[benchmark] name: N ms (limit M ms)` for each benchmark; documents quote only measured values.

**Commands:** `npm test`, `npm run test:coverage` (threshold 85, measured about 98% statements for the backend only). In this environment `npm test -- --verbose` prints per-test lines only with `--reporters default`.

**Why:** the course checks the counts from `TASKS.md`.

**How to apply:** when adding a check, add it to a matching `it()`; do not add or remove `it()` blocks. Related: [[hw2-architecture]].
