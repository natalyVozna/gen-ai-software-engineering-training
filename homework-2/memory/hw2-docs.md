---
name: hw2-docs
description: "HW2 documentation set: which file is written by which model, rules for docs, demo script, Mermaid count"
metadata:
  node_type: memory
  type: project
---

Five documents live in `homework-2/`: `README.md`, `HOWTORUN.md`, `API_REFERENCE.md`, `ARCHITECTURE.md`, `TESTING_GUIDE.md`, plus `demo/demo.sh` (create → import → classify → filter, `BASE_URL` overrides the API address).

**Models:** `ARCHITECTURE.md` opus/high, `API_REFERENCE.md` sonnet/medium, `README.md` sonnet/medium, `TESTING_GUIDE.md` haiku/high, `HOWTORUN.md` haiku/medium; the table is in the README.

**Rules:** English only; no placeholders; benchmark numbers only from the `[benchmark]` lines of `tests/test_performance.test.ts`; every command and cURL is run before it stays in a document; at least 3 Mermaid diagrams (there are 6); screenshot links only to existing files, with captions written after opening the image.

**Pitfalls:** a subagent that rewrites the README must keep the AI Workflow Log byte-for-byte (copy with `sed`, verify with `diff`). Parallel subagents must use different API ports, not 3000.

**Why:** `TASKS.md` Task 4 asks for different models per document and at least 3 Mermaid diagrams. **How to apply:** after any API change, update `API_REFERENCE.md` and re-run its cURL examples. Related: [[hw2-testing]].
