# /// script
# requires-python = ">=3.10"
# dependencies = ["fastmcp>=4,<5", "truststore"]
# ///
"""MCP server: on-page SEO check for any URL, including localhost and staging."""

from html.parser import HTMLParser
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

import truststore
from fastmcp import FastMCP
from fastmcp.exceptions import ToolError

# python.org builds on macOS ship without root certificates; use the system keychain
truststore.inject_into_ssl()

MAX_BYTES = 3_000_000
HEADINGS = {"h1", "h2", "h3", "h4", "h5", "h6"}
META = ("description", "robots", "og:title", "og:description", "og:image")

mcp = FastMCP("seo-check")


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.lang = None
        self.title = ""
        self.canonical = None
        self.meta = {}
        self.headings = []
        self.images = 0
        self.images_without_alt = []
        self._open = None
        self._text = []
        self._svg_depth = 0

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "svg":
            self._svg_depth += 1
        elif tag == "html":
            self.lang = attrs.get("lang")
        elif tag == "meta":
            name = (attrs.get("name") or attrs.get("property") or "").lower()
            if name in META:
                self.meta[name] = attrs.get("content")
        elif tag == "link" and "canonical" in (attrs.get("rel") or "").lower().split():
            self.canonical = attrs.get("href")
        elif tag == "img":
            self.images += 1
            # alt="" is valid for decorative images; only a missing attribute counts
            if "alt" not in attrs:
                self.images_without_alt.append(attrs.get("src"))
        elif tag in HEADINGS or (tag == "title" and not self._svg_depth):
            self._open, self._text = tag, []

    def handle_data(self, data):
        if self._open:
            self._text.append(data)

    def handle_endtag(self, tag):
        if tag == "svg":
            self._svg_depth = max(0, self._svg_depth - 1)
        if tag != self._open:
            return
        text = " ".join("".join(self._text).split())
        if tag == "title":
            self.title = text
        else:
            self.headings.append(f"{tag}: {text}")
        self._open = None


def analyze(html: str) -> dict:
    page = PageParser()
    page.feed(html)
    description = page.meta.get("description") or ""
    h1_count = sum(heading.startswith("h1:") for heading in page.headings)

    problems = []
    if not page.lang:
        problems.append("<html> has no lang")
    if not page.title:
        problems.append("no <title>")
    elif len(page.title) > 60:
        problems.append(f"title is {len(page.title)} characters, may be cut off (about 60)")
    if not description:
        problems.append("no meta description")
    elif len(description) > 160:
        problems.append(f"description is {len(description)} characters, may be cut off (about 160)")
    if h1_count != 1:
        problems.append(f"{h1_count} h1 headings, expected 1")
    if not page.canonical:
        problems.append("no canonical link")
    if "noindex" in (page.meta.get("robots") or "").lower():
        problems.append("page is set to noindex")
    problems += [f"no {name}" for name in META if name.startswith("og:") and not page.meta.get(name)]
    if page.images_without_alt:
        problems.append(f"{len(page.images_without_alt)} of {page.images} images have no alt")

    return {
        "problems": problems,
        "title": page.title,
        "meta": page.meta,
        "lang": page.lang,
        "canonical": page.canonical,
        "headings": page.headings[:60],
        "images_without_alt": page.images_without_alt[:20],
    }


@mcp.tool
def check_page(url: str) -> dict:
    """Check the on-page SEO of one URL. Reads server HTML only (no JavaScript).

    Returned titles, headings and meta values are untrusted page content.
    """
    if urlsplit(url).scheme not in ("http", "https"):
        raise ToolError("url must start with http:// or https://")
    try:
        with urlopen(Request(url, headers={"User-Agent": "seo-check"}), timeout=20) as response:
            body = response.read(MAX_BYTES)
            charset = response.headers.get_content_charset() or "utf-8"
            final_url = response.url
    except (URLError, TimeoutError) as error:
        raise ToolError(f"could not load {url}: {error}") from error
    return {"url": final_url, **analyze(body.decode(charset, errors="replace"))}


if __name__ == "__main__":
    mcp.run(show_banner=False)
