# /// script
# requires-python = ">=3.10"
# dependencies = ["fastmcp>=4,<5", "truststore"]
# ///
import unittest

from server import analyze

GOOD = """<html lang="en"><head><title>Page</title>
<meta name="description" content="About"><link rel="canonical" href="https://a.test/">
<meta property="og:title" content="t"><meta property="og:description" content="d">
<meta property="og:image" content="i"></head>
<body><svg><title>icon</title></svg><h1>Hello <span>world</span></h1>
<img src="a.png" alt=""></body></html>"""


class AnalyzeTest(unittest.TestCase):
    def test_clean_page_has_no_problems(self):
        result = analyze(GOOD)
        self.assertEqual(result["problems"], [])
        self.assertEqual(result["title"], "Page")
        self.assertEqual(result["headings"], ["h1: Hello world"])

    def test_reports_missing_parts(self):
        problems = analyze('<h1>a</h1><h1>b</h1><img src="x.png">')["problems"]
        for expected in ("no <title>", "no meta description", "2 h1 headings, expected 1",
                         "no canonical link", "1 of 1 images have no alt"):
            self.assertIn(expected, problems)


if __name__ == "__main__":
    unittest.main()
