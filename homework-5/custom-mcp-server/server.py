"""Custom MCP server: serves the first N words of lorem-ipsum.md."""

from pathlib import Path

from fastmcp import FastMCP
from fastmcp.exceptions import ToolError

SOURCE = Path(__file__).with_name("lorem-ipsum.md")
DEFAULT_WORD_COUNT = 30

mcp = FastMCP("lorem-ipsum")


def first_words(word_count: int) -> str:
    if word_count < 1:
        raise ToolError("word_count must be 1 or greater")
    words = SOURCE.read_text(encoding="utf-8").split()
    if word_count > len(words):
        raise ToolError(f"word_count is {word_count}, but the file has only {len(words)} words")
    return " ".join(words[:word_count])


@mcp.resource("lorem://words{?word_count}", mime_type="text/plain")
def lorem_words(word_count: int = DEFAULT_WORD_COUNT) -> str:
    """First word_count words of lorem-ipsum.md."""
    return first_words(word_count)


@mcp.tool
def read(word_count: int = DEFAULT_WORD_COUNT) -> str:
    """Return the first word_count words (default 30) from the lorem ipsum resource."""
    return lorem_words(word_count)


if __name__ == "__main__":
    mcp.run(show_banner=False)
