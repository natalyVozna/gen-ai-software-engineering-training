# Homework 5: MCP Servers

- **Student Name:** Natalia Nesterchuk
- **Date:** 2026-12-29
- **AI Tools Used:** Claude Code (Sonnet 5.6)

Claude Code connected to five MCP servers: three external ones and two custom FastMCP servers.

```
                 ┌── github       (remote, HTTP, token)   → my fork: PRs, commits
Claude Code ─────┼── filesystem   (local, stdio, npx)     → this folder
  (.mcp.json)    ├── notion       (remote, HTTP, OAuth)   → bug database
                 ├── lorem-ipsum  (local, stdio, FastMCP) → lorem-ipsum.md
                 └── seo-check    (local, stdio, FastMCP) → any web page (extra)
```

| Server | What I asked | Result |
|--------|--------------|--------|
| GitHub | Recent pull requests and commits of my fork | [screenshot](docs/screenshots/github-mcp-result.png) |
| Filesystem | List this folder | [screenshot](docs/screenshots/filesystem-mcp-result.png) |
| Notion | "Give me the tickets/pages of the last 5 bugs on a project" | [screenshot](docs/screenshots/jira-or-notion-mcp-result.png) |
| lorem-ipsum | Call `read` with `word_count=10` | [screenshot](docs/screenshots/custom-mcp-read-tool-result.png) |
| seo-check | Check SEO of `https://example.com` | [screenshot](docs/screenshots/seo-mcp-result.png) |

## Resources and tools

- **Resources** are URIs that Claude can read from (files, APIs). Here: `lorem://words{?word_count}` returns the first `word_count` words of `lorem-ipsum.md` (default 30).
- **Tools** are actions Claude can call. Here: `read(word_count=30)` returns the content of that resource.

## Custom server: lorem-ipsum

[`custom-mcp-server/server.py`](custom-mcp-server/server.py) has one helper shared by the resource and the tool. A `word_count` below 1 or above the file length returns an error instead of a shorter text, so the result always has exactly the requested number of words.

## Extra server: seo-check

Beyond the task, a server for daily web work. Its tool `check_page(url)` loads one page and reports problems with the title, description, `h1`, canonical link, Open Graph tags, `noindex` and images without `alt`. It works with production, staging and `localhost`. It reads the server HTML only, so content added by JavaScript is not seen.

[`seo-mcp-server/server.py`](seo-mcp-server/server.py) accepts only `http` and `https` URLs, limits the page size, and marks page text as untrusted (it may contain instructions aimed at the AI).

## Security choices

- No secrets in the repository: `.mcp.json` reads the GitHub token from the `GITHUB_PAT` environment variable.
- GitHub server runs read-only (`X-MCP-Readonly`), with a fine-grained token limited to one repository.
- Filesystem server gets only this folder. Its version is pinned.

## How AI was used

Claude Code wrote the configuration, the server, the tests, the demo and the docs from the task file. It checked the local servers with a real MCP client and with `claude -p`.

What was caught and corrected: the first version of `lorem-ipsum.md` had a `# Lorem ipsum` heading, and `#`, `Lorem`, `ipsum` were counted as words. The heading was removed.

In `seo-check`, the first HTTPS request failed with `CERTIFICATE_VERIFY_FAILED`, because this Python build had no root certificates. The server now uses `truststore`, which reads them from the system.

How to run: [HOWTORUN.md](HOWTORUN.md).
