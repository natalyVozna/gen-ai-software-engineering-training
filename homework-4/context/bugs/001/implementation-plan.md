# Implementation plan: bug 001

Test command (run after each change): `npm test` (from `homework-4/`).

## Change 1: pagination, `src/tasks.js`

Before:
```js
const offset = page * limit;
```
After:
```js
const offset = (page - 1) * limit;
```

## Change 2: overdue, `src/tasks.js`

Before:
```js
return task.dueDate > today;
```
After:
```js
return task.dueDate < today;
```

## Change 3: path traversal, `src/files.js`

Before:
```js
const filePath = path.join(ATTACHMENTS_DIR, name);
if (!fs.existsSync(filePath)) return null;
```
After:
```js
const filePath = path.resolve(ATTACHMENTS_DIR, name);
if (!filePath.startsWith(ATTACHMENTS_DIR + path.sep)) {
  const err = new Error('invalid file name');
  err.status = 400;
  throw err;
}
if (!fs.existsSync(filePath)) return null;
```
`src/server.js` already turns `err.status` into the HTTP status, so no change there.

## Do not
- Do not add or edit tests (the unit-test-generator agent does that).
- Do not touch other files.

## Manual check
```bash
npm start
curl "localhost:3000/tasks?page=1&limit=2"        # ids 1 and 2
curl "localhost:3000/tasks/overdue"               # ids 1 and 4 (open, past due)
curl -i "localhost:3000/files/..%2Fsecret.txt"    # 400
curl "localhost:3000/files/report.txt"            # 200
```
