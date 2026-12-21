---
name: research-quality-measurement
description: Levels and criteria for rating bug research after verification. Used by research-verifier to fill the "Research Quality" fields.
---

# Research quality measurement

Check every `file:line` reference and every code snippet in the research against the real source. Then pick one level.

## Levels

| Level | Label | Criteria |
|-------|-------|----------|
| 4 | EXCELLENT | 100% of references correct, all snippets match, root cause and fix direction correct |
| 3 | GOOD | at least 90% correct, no wrong root cause; small line shifts only (1-3 lines) |
| 2 | FAIR | 70-89% correct, or a snippet that does not match the source, but root cause still right |
| 1 | POOR | below 70% correct, or a wrong root cause, or references to files that do not exist |

Rules:
- A reference is **correct** if the file exists, the line exists, and the snippet is on that exact line.
- A reference is **off** if the snippet exists in the file but on another line (record the real line).
- A reference is **invalid** if the file or line does not exist, or the snippet is nowhere in the file.
- Pass/fail: levels 4 and 3 = PASS, levels 2 and 1 = FAIL (the planner must correct the research first).
- Always compute the score as `correct / total references` and show the numbers.

## Output format

```
Research Quality: <LABEL> (level <n>/4), score <correct>/<total>
```

Use the same line in "Verification Summary" and in "Research Quality Assessment" (add 1-3 sentences of reasoning there).
