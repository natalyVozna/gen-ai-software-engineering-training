# How to run

## Environment setup

| Need | For |
|------|-----|
| Node.js 22 or newer (tested on 24) | app and tests |
| bash, git, curl | scripts |
| Claude Code CLI, signed in (`claude auth login`) | pipeline only |

No `npm install`, no `.env`, no dependencies. All commands run from `homework-4/`.

## Run the app

```bash
npm start
```

Serves `http://localhost:3000` (set `PORT` to change): `GET /tasks?page=&limit=&status=`, `GET /tasks/overdue`, `GET /tasks/:id`, `POST /tasks`, `GET /files/:name`.

Demo of the three fixes (starts and stops the server itself):

```bash
bash demo/demo.sh
```

## Testing guide

```bash
npm test
```

Expected: 18 tests pass.

Manual checks (with `npm start` running):

| Command | Expected |
|---------|----------|
| `curl "localhost:3000/tasks?page=1&limit=2"` | tasks 1 and 2 |
| `curl "localhost:3000/tasks/overdue"` | tasks 1 and 4 (on the current date) |
| `curl -i "localhost:3000/files/..%2Fsecret.txt"` | `400` |

## Run the pipeline

Preview the commands without calling any model:

```bash
npm run pipeline:dry
```

Full run from the "before" state. It calls paid models; each stage is capped at $2 (`PIPELINE_BUDGET_USD` changes it). The log goes to `docs/pipeline-run.log`.

```bash
npm run reset
```

```bash
npm run pipeline
```

`reset` restores the buggy code and removes agent outputs and generated tests. It overwrites local changes in `src/`, `tests/`, `data/` and `context/`, and needs the branch history. To return to the committed fixed state:

```bash
git restore --source=HEAD --staged --worktree -- .
```
