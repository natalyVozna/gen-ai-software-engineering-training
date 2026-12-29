"""Tests the server through a real MCP client (in-memory transport)."""

import unittest

from fastmcp import Client
from fastmcp.exceptions import ToolError

from server import SOURCE, mcp


class LoremServerTest(unittest.IsolatedAsyncioTestCase):
    async def read_tool(self, **arguments):
        async with Client(mcp) as client:
            return (await client.call_tool("read", arguments)).data

    async def read_resource(self, uri):
        async with Client(mcp) as client:
            return (await client.read_resource(uri))[0].text

    async def test_tool_returns_30_words_by_default(self):
        self.assertEqual(len((await self.read_tool()).split()), 30)

    async def test_tool_returns_requested_words_in_file_order(self):
        expected = SOURCE.read_text(encoding="utf-8").split()[:7]
        self.assertEqual((await self.read_tool(word_count=7)).split(), expected)

    async def test_resource_returns_30_words_by_default(self):
        self.assertEqual(len((await self.read_resource("lorem://words")).split()), 30)

    async def test_resource_accepts_word_count(self):
        text = await self.read_resource("lorem://words?word_count=12")
        self.assertEqual(len(text.split()), 12)

    async def test_tool_rejects_zero(self):
        with self.assertRaisesRegex(ToolError, "1 or greater"):
            await self.read_tool(word_count=0)

    async def test_tool_rejects_more_words_than_the_file_has(self):
        with self.assertRaisesRegex(ToolError, "only"):
            await self.read_tool(word_count=100_000)


if __name__ == "__main__":
    unittest.main()
