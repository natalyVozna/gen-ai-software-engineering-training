---
name: hw2-import
description: "HW2 bulk import: file formats (CSV tags/metadata, JSON, XML), responses and the first problems with their fixes (step 5)"
metadata:
  node_type: memory
  type: project
  originSessionId: f078f294-2ebb-441f-be44-4614f24fc79f
  modified: 2026-12-01T10:18:48.571Z
---

`POST /tickets/import`: one file (max 1 MB and 1000 records) in multipart field `file`. Format by extension, then by the file's Content-Type, else 415. 200 `{ total, successful, failed, errors: [{ row, field, message }] }`, partial success allowed; broken, empty, non-UTF-8 file or more than 1000 records → 400 `INVALID_FILE` and nothing is created. UTF-8 BOM is accepted.

**Formats:**
- CSV: `tags` separated by `;`; `metadata_source`, `metadata_browser`, `metadata_device_type` columns; empty cell = field not sent; duplicate column or wrong cell count → 400.
- JSON: top-level array.
- XML: `<tickets><ticket>…<tags><tag>…</tag></tags><metadata><source>…</source></metadata></ticket></tickets>`; empty element = field not sent; values stay strings; any `<!DOCTYPE` → 400.

**First problems and fixes:**
- Without a record limit a 900 KB file of empty records gave a ~150 MB error report → limit of 1000 records.
- `fast-xml-validator` types declare `ValidationError`, but it is not exported → `instanceof` threw, 500. Check the error's `line`/`col` instead.
- `instanceof TypeError` fails under Jest for `TextDecoder` errors → use `isUtf8` from `node:buffer`.
- `fast-xml-parser`: numeric references need `htmlEntities: true`; `trimValues` trims around CDATA, so it is off.
- Scripted edits with `python3` exit 137 without output here → edit files with the editor tools and check the diff.

**How to apply:** code is in `src/services/importService.ts` and `src/services/importParsers/`; the file size limit is `IMPORT_MAX_BYTES` in `src/models/ticket.ts`, the record limit in `importService.ts`. Sample data and invalid files are in `tests/fixtures/`; import accepts `?auto_classify=true`. Related: [[hw2-ticket-api]], [[hw2-architecture]], [[hw2-classification]].
