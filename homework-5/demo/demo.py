"""Starts the lorem-ipsum and filesystem servers from .mcp.json and calls them."""

import asyncio
import json
import os
from pathlib import Path

from fastmcp import Client

ROOT = Path(__file__).resolve().parent.parent


async def main():
    servers = json.loads((ROOT / ".mcp.json").read_text())["mcpServers"]
    os.chdir(ROOT)

    async with Client({"mcpServers": {"lorem": servers["lorem-ipsum"]}}) as client:
        print("tools:", [tool.name for tool in await client.list_tools()])
        print("\nread():", (await client.call_tool("read", {})).data)
        print("\nread(word_count=10):", (await client.call_tool("read", {"word_count": 10})).data)
        resource = await client.read_resource("lorem://words?word_count=5")
        print("\nlorem://words?word_count=5:", resource[0].text)

    async with Client({"mcpServers": {"fs": servers["filesystem"]}}) as client:
        listing = await client.call_tool("list_directory", {"path": str(ROOT)})
        print("\nfilesystem list_directory:\n" + listing.content[0].text)


asyncio.run(main())
