# Verified research: bug 001 (Tasks API)

## Verification Summary

**FAIL**. Root causes are right, but 2 of 8 references point to the wrong line. The planner must use the corrected lines below.

Research Quality: FAIR (level 2/4), score 6/8

## Verified Claims

| # | Claim | file:line | Status |
|---|-------|-----------|--------|
| 1 | Offset computed as `const offset = page * limit;` | `src/tasks.js:9` | OFF (real: `src/tasks.js:6`) |
| 2 | `page` defaults to 1 | `src/server.js:36` | OK |
| 3 | Inverted check `return task.dueDate > today;` | `src/tasks.js:18` | OK |
| 4 | `overdue()` calls `isOverdue` | `src/tasks.js:22` | OK |
| 5 | `/tasks/overdue` route | `src/server.js:41-43` | OK |
| 6 | `files.readAttachment(decodeURIComponent(parts[1]))` | `src/server.js:52` | OK |
| 7 | `const filePath = path.join(ATTACHMENTS_DIR, name);` | `src/files.js:9` | OK |
| 8 | `return fs.readFileSync(filePath, 'utf8');` | `src/files.js:15` | OFF (real: `src/files.js:11`; the file has only 15 lines, and line 15 is empty) |

Root causes checked against code:
- Bug 1: `paginate` uses `page * limit` while pages start at 1 (`src/server.js:36`, `src/tasks.js:10`), so page 1 skips the first `limit` items. Correct. Fix `(page - 1) * limit` is correct.
- Bug 2: `>` returns tasks due in the future, not past ones. Correct. Fix `<` is correct.
- Bug 3: `decodeURIComponent` turns `..%2Fsecret.txt` into `../secret.txt`, and `path.join` resolves it to `data/secret.txt` (file exists). There is no containment check. Correct. The fix direction (`path.resolve` + prefix check against `ATTACHMENTS_DIR + path.sep`) is correct.
- Tests: 7 tests (`tests/tasks.test.js` 4, `tests/server.test.js` 3). Matches the research.

## Discrepancies Found

1. `src/tasks.js:9` → correct line **`src/tasks.js:6`**:
   ```js
   const offset = page * limit;
   ```
   (Line 9 is empty. `paginate` covers lines 5-8.)
2. `src/files.js:15` → correct line **`src/files.js:11`**:
   ```js
   return fs.readFileSync(filePath, 'utf8');
   ```
   (Line 10 is the existence check `if (!fs.existsSync(filePath)) return null;`. Line 14 is `module.exports`.)

## Research Quality Assessment

Research Quality: FAIR (level 2/4), score 6/8

6 of 8 references are correct (75%). The rubric puts 70-89% at level 2, and one reference is 4 lines off, which is more than the 1-3 line shift that level 3 allows. All three root causes and fix directions match the code, so only the line numbers need correcting.

## References

- `context/bugs/001/research/codebase-research.md:1-41`
- `src/tasks.js:5-8` (paginate), `:10-14` (list), `:16-19` (isOverdue), `:21-23` (overdue)
- `src/server.js:35-40` (/tasks, page default), `:41-43` (/tasks/overdue), `:51-54` (/files/:name)
- `src/files.js:6` (ATTACHMENTS_DIR), `:8-12` (readAttachment)
- `data/secret.txt`, `data/attachments/report.txt` (files exist)
- `tests/tasks.test.js`, `tests/server.test.js` (7 tests in total)
