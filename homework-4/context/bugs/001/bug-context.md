# Bug context 001: Tasks API

App: `src/` (Node `node:http`, in-memory data). Run `npm start`, test `npm test`.

| # | Type | Where | Symptom | Expected |
|---|------|-------|---------|----------|
| 1 | Bug | `src/tasks.js` `paginate` | `GET /tasks?page=1&limit=2` returns tasks 3-4 | page 1 returns tasks 1-2 |
| 2 | Bug | `src/tasks.js` `isOverdue` | `GET /tasks/overdue` lists tasks due in the future, skips past-due ones | only open tasks with `dueDate` before today |
| 3 | Security (path traversal) | `src/files.js` `readAttachment`, called from `src/server.js` | `GET /files/..%2Fsecret.txt` returns `data/secret.txt` | 400/404, never read outside `data/attachments/` |

## Reproduce

```bash
npm start
curl "localhost:3000/tasks?page=1&limit=2"
curl "localhost:3000/tasks/overdue"
curl "localhost:3000/files/..%2Fsecret.txt"
```

## Done when

- Bugs 1-2 fixed, path traversal blocked.
- `npm test` passes, new tests cover the changed code only.
