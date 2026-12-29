#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."
uv run --with-requirements custom-mcp-server/requirements.txt python demo/demo.py
echo "Unit tests:"
uv run --with-requirements custom-mcp-server/requirements.txt python -m unittest discover -s custom-mcp-server -v
uv run -q seo-mcp-server/test_server.py
