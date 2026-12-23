# Test report: bug 001

## Tests Added

File: `tests/tasks.fix.test.js`
- should return the first page when page is 1
- should return the last partial page when page is the last one
- should return an empty page when page is beyond the end
- should mark a past-due open task as overdue when today is given
- should not mark a future-due open task as overdue when today is given
- should not mark a task due today as overdue when today is given
- should not mark a past-due done task as overdue when today is given

File: `tests/files.fix.test.js`
- should throw 400 when name traverses up with ../
- should throw 400 when name is an absolute path
- should throw 400 when name points into a sibling folder with a shared prefix
- should return file content when name is a valid file inside attachments

Existing test files were not modified.

## Run Result

Command: `npm test` (runs `node --test "tests/*.test.js"`)

- Total: 18
- Pass: 18
- Fail: 0
- Cancelled / skipped / todo: 0

Of the 18, 11 are new (from the files above) and 7 are existing. No new test failed on the first run, so no test changes were needed after the run.

## FIRST Checklist

- **F (Fast)**: All new tests are pure function calls with no network, no sleep and no server. Each runs in under 1 ms. The only I/O is one `readFileSync` of a file inside the repo.
- **I (Independent)**: Each test builds its own input (inline arrays and task objects). No test depends on store state or on the order of other tests.
- **R (Repeatable)**: `today` is passed explicitly to `isOverdue`, so the real date is never used. The file tests use a fixed repo path (`data/attachments/report.txt`).
- **S (Self-validating)**: Every test uses `node:assert/strict` (`assert.equal`, `assert.deepEqual`, `assert.throws`) with at least one assertion. Pass/fail comes from the assertion alone.
- **T (Timely)**: The tests are in new files under `tests/` in the same change as the fix. The source code is not edited.

## Coverage of Changes

| Change (fix-summary.md) | Location | Tests that cover it |
|---|---|---|
| 1. Pagination offset `(page - 1) * limit` | `src/tasks.js:6` (`paginate`) | first page, last partial page, page beyond end (`tasks.fix.test.js`) |
| 2. Overdue comparison `task.dueDate < today` | `src/tasks.js:18` (`isOverdue`) | past-due open, future-due open, due today (boundary), past-due done (`tasks.fix.test.js`) |
| 3. Path check with `path.resolve` and `startsWith(ATTACHMENTS_DIR + path.sep)`, throws 400 | `src/files.js:9-13` (`readAttachment`) | `../secret.txt`, absolute path, sibling folder with shared prefix, valid `report.txt` (`files.fix.test.js`) |

Notes:
- `list()` and `overdue()` were not tested directly. They read from the in-memory store, so they are not isolated. The changed logic they call (`paginate` and `isOverdue`) is tested directly.
- The "file not found returns null" branch in `readAttachment` is not changed by the fix, so it is out of scope and not tested here.
- HTTP-level behavior (400 status on `/files/..%2Fsecret.txt`) was not covered by these unit tests. It is in the manual verification list in `fix-summary.md`.
