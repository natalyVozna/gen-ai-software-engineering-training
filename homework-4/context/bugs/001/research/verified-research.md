# Verified research: bug 001 (Tasks API)

## Verification Summary

**FAIL.** All three root causes are correct. Two of the eight `file:line` references point to the wrong line. The Bug Planner must use the corrected lines below.

Research Quality: FAIR (level 2/4), score 6/8

## Verified Claims

| # | Claim | file:line | Status |
|---|-------|-----------|--------|
| 1 | Offset computed as `page * limit` | `src/tasks.js:9` | OFF (real: `src/tasks.js:6`) |
| 2 | `page` defaults to 1 | `src/server.js:36` | OK |
| 3 | Overdue check `task.dueDate > today` | `src/tasks.js:18` | OK |
| 4 | `overdue()` uses `isOverdue` | `src/tasks.js:22` | OK |
| 5 | Overdue route `/tasks/overdue` | `src/server.js:41-43` | OK |
| 6 | `decodeURIComponent(parts[1])` passed to `readAttachment` | `src/server.js:52` | OK |
| 7 | `path.join(ATTACHMENTS_DIR, name)` with no containment check | `src/files.js:9` | OK |
| 8 | `fs.readFileSync(filePath, 'utf8')` | `src/files.js:15` | OFF (real: `src/files.js:11`; the file has only 15 lines) |

Root cause checks:
- **Pagination:** confirmed. With page 1 and limit 2, the offset is 2, so the first page skips items 0-1. The fix `(page - 1) * limit` is correct.
- **Overdue:** confirmed. `>` returns tasks due in the future. It must be `<`. `done` tasks and tasks without `dueDate` are already excluded (`src/tasks.js:17`).
- **Path traversal:** confirmed. The WHATWG URL parser leaves `%2F` encoded in `pathname`, so `split('/')` keeps `..%2Fsecret.txt` as one segment. `decodeURIComponent` then turns it into `../secret.txt`, and `path.join` resolves that to `data/secret.txt`, which exists. The fix direction (`path.resolve`, then require the path to start with `ATTACHMENTS_DIR + path.sep`) is correct.
- **Tests:** confirmed. There are 7 tests (`tests/tasks.test.js`: 4, `tests/server.test.js`: 3).

## Discrepancies Found

1. **Pagination offset.** The research says `src/tasks.js:9`. The correct reference is **`src/tasks.js:6`**:
   ```js
     const offset = page * limit;
   ```
   (Line 9 is blank. `paginate()` spans lines 5-8.)

2. **File read.** The research says `src/files.js:15`. The correct reference is **`src/files.js:11`**:
   ```js
     return fs.readFileSync(filePath, 'utf8');
   ```
   (Line 15 is past the end of the code. The `existsSync` check is at line 10, and `readAttachment()` spans lines 8-12.)

## Research Quality Assessment

Research Quality: FAIR (level 2/4), score 6/8

The research correctly identifies all three root causes and gives valid fix directions. However, only 75% of its references are correct. One reference is off by 3 lines and the other by 4. The 4-line shift is larger than level 3 allows, so the score falls in the 70-89% band.

## References

- `context/bugs/001/research/codebase-research.md:1-41`
- `src/tasks.js:5-8` (paginate, offset at 6), `:16-19` (isOverdue, comparison at 18), `:21-23` (overdue)
- `src/server.js:35-40` (GET /tasks, page default at 36), `:41-43` (GET /tasks/overdue), `:51-54` (GET /files, decode at 52)
- `src/files.js:6` (ATTACHMENTS_DIR), `:8-12` (readAttachment: join at 9, exists at 10, read at 11)
- `data/attachments/report.txt`, `data/secret.txt` (both exist)
- `tests/tasks.test.js`, `tests/server.test.js` (7 tests total)
