# Fix summary: bug 001

## Changes Made

### Change 1: pagination
- File: `src/tasks.js:6`
- Before: `const offset = page * limit;`
- After: `const offset = (page - 1) * limit;`
- Test result: `npm test` → 7 pass, 0 fail

### Change 2: overdue
- File: `src/tasks.js:18`
- Before: `return task.dueDate > today;`
- After: `return task.dueDate < today;`
- Test result: `npm test` → 7 pass, 0 fail

### Change 3: path traversal
- File: `src/files.js:9-10`
- Before:
  ```js
  const filePath = path.join(ATTACHMENTS_DIR, name);
  if (!fs.existsSync(filePath)) return null;
  ```
- After:
  ```js
  const filePath = path.resolve(ATTACHMENTS_DIR, name);
  if (!filePath.startsWith(ATTACHMENTS_DIR + path.sep)) {
    const err = new Error('invalid file name');
    err.status = 400;
    throw err;
  }
  if (!fs.existsSync(filePath)) return null;
  ```
- Test result: `npm test` → 7 pass, 0 fail

## Overall Status

SUCCESS. Final `npm test`: tests 7, pass 7, fail 0.

## Manual Verification

Not run by the fixer (server not started). Commands from the plan:

```bash
npm start
curl "localhost:3000/tasks?page=1&limit=2"        # expected: ids 1 and 2
curl "localhost:3000/tasks/overdue"               # expected: ids 1 and 4 (open, past due)
curl -i "localhost:3000/files/..%2Fsecret.txt"    # expected: 400
curl "localhost:3000/files/report.txt"            # expected: 200
```

## References

- Plan: `context/bugs/001/implementation-plan.md`
- Files changed: `src/tasks.js`, `src/files.js`
