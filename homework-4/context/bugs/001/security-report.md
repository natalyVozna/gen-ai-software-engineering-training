# Security report: bug 001

## Summary

**Verdict: PASS.** The path traversal in `GET /files/:name` is closed. I found no CRITICAL or HIGH issues. The remaining findings are hardening items in code around the fix.

| Severity | Count |
|----------|-------|
| CRITICAL | 0 |
| HIGH     | 0 |
| MEDIUM   | 1 |
| LOW      | 4 |
| INFO     | 2 |

## Findings

| # | Severity | Location | Issue | Remediation |
|---|----------|----------|-------|-------------|
| 1 | MEDIUM | `src/server.js:13-16` | `readBody` puts no limit on body size. A client can send a large `POST /tasks` body and use up the server's memory (DoS). | Cap the body size, e.g. 1 MB. When the cap is passed, return 413 and call `req.destroy()`. |
| 2 | LOW | `src/server.js:57` | The catch-all handler sends back `err.message` for every error, including unexpected 500s (fs errors, `URIError: URI malformed` from `decodeURIComponent`). This can expose internal details. | For errors that carry an explicit `err.status`, send their message. For anything else, return a generic `"internal error"` and log the details on the server. A bad percent-encoding should return 400. |
| 3 | LOW | `src/files.js:9-16` | The check compares paths as strings only. A symlink inside `data/attachments/` that points outside the directory is still followed. | Run `fs.realpathSync` on the resolved path, then repeat the `startsWith(ATTACHMENTS_DIR + path.sep)` check against the real path. Also reject anything that is not a regular file (`fs.statSync(...).isFile()`). |
| 4 | LOW | `src/server.js:36-37`, `src/tasks.js:5-7` | `page` and `limit` are not validated. `NaN`, `0`, negative or very large values give wrong slices. For example, `page=0` gives `slice(-limit, 0)`. | Require positive integers (`Number.isInteger(n) && n >= 1`) and cap `limit`, e.g. at 100. Return 400 otherwise. |
| 5 | LOW | `src/tasks.js:31` | `dueDate` from the request body is stored without a type or format check. A non-string value breaks the `<` comparison in `isOverdue`. | Accept only `null` or a string matching `YYYY-MM-DD`. Return 400 otherwise. |
| 6 | INFO | `src/server.js:53` | Attachment content goes out as `text/plain` without `X-Content-Type-Options: nosniff`. Old browsers could sniff it as HTML, which is an XSS risk. | Add the `X-Content-Type-Options: nosniff` header in `send()`. |
| 7 | INFO | `src/files.js:15-16` | There is a time-of-check/time-of-use gap between `existsSync` and `readFileSync`. | Drop `existsSync`. Call `readFileSync` and map `ENOENT` to `null`. |

No hardcoded secrets were found. The project has no runtime dependencies (Node built-ins only). There is no CSRF exposure: the API has no auth or cookies.

## Original vulnerability

**Closed.** `path.resolve(ATTACHMENTS_DIR, name)` turns the input into a canonical absolute path. The check `startsWith(ATTACHMENTS_DIR + path.sep)` then requires that path to be strictly inside the directory. `ATTACHMENTS_DIR` comes from `path.join`, so it is already normalized and has no trailing separator. I traced each bypass attempt below:

| Input (after `decodeURIComponent`) | Resolved path | Result |
|---|---|---|
| `../secret.txt` (sent as `..%2Fsecret.txt`) | `data/secret.txt` | 400 |
| `../../package.json` | project root | 400 |
| `/etc/passwd` (absolute path) | `/etc/passwd` | 400 |
| `../attachments-evil/x` (prefix trick) | `data/attachments-evil/x` | 400, because the `+ path.sep` blocks the prefix match |
| `sub/../../secret.txt` | `data/secret.txt` | 400 |
| `.`, `""` | `ATTACHMENTS_DIR` itself | 400 |
| `%2e%2e%2f...` (double-encoded `%252e`) | decoded only once, so it stays a literal filename inside the directory | 404 |
| `..\secret.txt` | on POSIX, `\` is an ordinary filename character | 404 |
| name containing `\0` | `existsSync` returns false | 404 |

Only one decode happens (`server.js:52`), and it runs before the check, so no encoded variant reaches the filesystem without being checked. The one remaining gap is following symlinks (finding #3). That needs write access to the attachments directory, so it is not remotely exploitable in the current app.

The pagination (`tasks.js:6`) and overdue (`tasks.js:18`) changes have no security impact.

## Files reviewed

- `context/bugs/001/fix-summary.md`
- `src/files.js`
- `src/tasks.js`
- `src/server.js` (calls both changed modules)
- `src/store.js`
- `package.json`
