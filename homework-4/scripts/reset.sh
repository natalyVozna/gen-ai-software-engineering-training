#!/usr/bin/env bash
# Restores the "before" state: seeded bugs, no agent outputs, no generated tests.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

BASE="$(git log --grep='^HW4: state before pipeline' --format=%H -1)"
[[ -n "$BASE" ]] || { echo "Cannot find the 'HW4: state before pipeline' commit"; exit 1; }

git checkout "$BASE" -- src tests data context
rm -f tests/*.fix.test.js docs/pipeline-run.log
B=context/bugs/001
rm -f $B/fix-summary.md $B/security-report.md $B/test-report.md $B/research/verified-research.md
git clean -fdq -- src tests data context
echo "Reset to state before pipeline ($BASE)"
