---
name: hw2-classification
description: "HW2 auto-classification rules, confidence formula, override and logging behaviour (step 6)"
metadata:
  node_type: memory
  type: project
  originSessionId: 6f486f4b-b113-4225-b006-b94ac0507fae
  modified: 2026-12-01T10:18:48.543Z
---

Rules live in `src/services/classifier.ts`; the full keyword tables are in the README section "Auto-classification".

- Whole words, no stemming: a keyword is a group of variants that counts once; the longer phrase claims its text (per dimension: category, priority).
- Whitespace runs (line breaks, double spaces) are collapsed before matching; without this a split phrase such as "production down" was missed.
- Category score: 2 in the subject, 1 in the description; tie order account_access > billing_question > bug_report > technical_issue > feature_request; no keywords → other.
- Priority: urgent > high > low, else medium.
- Confidence: `min(0.95, top/total × min(1, 0.4 + 0.2×top))`, 2 decimals; no keywords → 0.2.
- `?auto_classify=true` on create/import keeps sent category/priority and sets `overridden` if they differ.
- `POST /tickets/:id/auto-classify` replaces manual values (`overridden` false); a differing `PUT` sets `overridden` true.
- `ClassificationLog`: in-memory plus one JSON line on the console.

**Why:** the user chose to keep explicit values on create, to overwrite on explicit re-classification, and required one match per text fragment and per word variant so that confidence is not inflated.

**How to apply:** when adding a keyword, add spellings to the existing group and cover it in `tests/test_categorization.test.ts`. Related: [[hw2-ticket-api]], [[hw2-import]].
