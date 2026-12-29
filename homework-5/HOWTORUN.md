# How to run

## Environment setup

| Need | Used for | Tested with |
|------|----------|-------------|
| Claude Code | MCP client | 2.1.332 |
| [uv](https://docs.astral.sh/uv/) | both custom servers (installs Python packages itself) | 0.13.6 |
| Node.js + npx | filesystem server | 24.22 |
| GitHub account | GitHub server | — |
| Notion account | Notion server | — |

Dependencies are listed in [`custom-mcp-server/requirements.txt`](custom-mcp-server/requirements.txt) (`fastmcp`). `uv run` installs them on first start. Without uv:

```bash
python3 -m venv .venv
.venv/bin/pip install -r custom-mcp-server/requirements.txt
```

## Run the custom server

From `homework-5/`:

```bash
uv run --with-requirements custom-mcp-server/requirements.txt python custom-mcp-server/server.py
```

It waits for an MCP client on stdin/stdout. Stop it with `Ctrl+C`. Claude Code starts it by itself, so this step is only a check.

## Connect the MCP configuration

1. Create a GitHub fine-grained token (Settings → Developer settings → Personal access tokens). Repository access: only your repository. Permissions: `Contents: Read`, `Pull requests: Read`.
2. In a terminal, from `homework-5/`, paste the token when the cursor waits (nothing is shown):

```bash
read -rs GITHUB_PAT && export GITHUB_PAT
```

3. Start Claude Code from the same terminal and approve the servers from `.mcp.json`:

```bash
claude
```

4. Run `/mcp`, choose `notion`, then **Authenticate** and sign in.
5. `/mcp` should show all five servers as connected.

## Use and test the `read` tool

Prompts for Claude Code:

- `Call the read tool of lorem-ipsum` → first 30 words
- `Call the read tool of lorem-ipsum with word_count=10` → `Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do`

## Use the `check_page` tool

Prompt: `Check SEO of https://example.com with seo-check` → a list of problems (no meta description, no `h1`, no canonical link, no Open Graph tags).

Its dependencies are declared at the top of `seo-mcp-server/server.py`, so `uv run seo-mcp-server/server.py` is enough to start it.

## Testing guide

Runs a demo against the custom and filesystem servers from `.mcp.json`, then the unit tests of both custom servers:

```bash
bash demo/demo.sh
```

Expected: the `read` results, the folder listing and `Ran 6 tests ... OK` and `Ran 2 tests ... OK`. The two `Error calling tool 'read'` log lines come from the tests that check invalid input.
