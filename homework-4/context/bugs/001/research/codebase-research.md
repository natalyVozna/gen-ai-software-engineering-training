# Codebase research: bug 001 (Tasks API)

Author: bug-researcher. Not yet verified.

## Findings

### 1. Wrong page offset
- `src/tasks.js:9` computes the offset:
  ```js
  const offset = page * limit;
  ```
- Pages start at 1 (`src/server.js:36` defaults `page` to 1), so page 1 skips the first `limit` items.
- Fix direction: `(page - 1) * limit`.

### 2. Overdue check is inverted
- `src/tasks.js:18`:
  ```js
  return task.dueDate > today;
  ```
- A task is overdue when its due date is before today, so `>` must be `<`.
- Used by `overdue()` at `src/tasks.js:22` and exposed at `src/server.js:41-43`.

### 3. Path traversal in attachments
- `src/server.js:52` decodes the URL segment (`%2F` becomes `/`) and passes it on:
  ```js
  const content = files.readAttachment(decodeURIComponent(parts[1]));
  ```
- `src/files.js:9` joins it without checking the result stays inside the folder:
  ```js
  const filePath = path.join(ATTACHMENTS_DIR, name);
  ```
- `src/files.js:15` then reads the file:
  ```js
  return fs.readFileSync(filePath, 'utf8');
  ```
- Proof: `GET /files/..%2Fsecret.txt` returns `data/secret.txt`.
- Fix direction: `path.resolve`, then require the result to start with `ATTACHMENTS_DIR + path.sep`.

## Tests
- `npm test` runs `tests/*.test.js` (7 tests, all pass before the fix). None cover pagination, overdue or traversal.
