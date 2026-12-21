#!/usr/bin/env bash
# Runs the 4-agent pipeline (plus researcher and planner) with one command.
# Usage: bash run-pipeline.sh [--dry-run]
# Env:   PIPELINE_BUDGET_USD (default 2) = max spend per stage.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

DRY_RUN=0
[[ "${1:-}" == "--dry-run" ]] && DRY_RUN=1

BUG=context/bugs/001
BUDGET="${PIPELINE_BUDGET_USD:-2}"
LOG=docs/pipeline-run.log
STAGES=(bug-researcher research-verifier bug-planner bug-fixer security-verifier unit-test-generator)

expected() {
  case "$1" in
    bug-researcher) echo "$BUG/research/codebase-research.md" ;;
    research-verifier) echo "$BUG/research/verified-research.md" ;;
    bug-fixer) echo "$BUG/fix-summary.md" ;;
    security-verifier) echo "$BUG/security-report.md" ;;
    unit-test-generator) echo "$BUG/test-report.md" ;;
    *) echo "" ;;
  esac
}

mkdir -p docs
: > "$LOG"
log() { echo "$*" | tee -a "$LOG"; }

# frontmatter value: field <file> <key>
field() { awk -v k="$2" '/^---$/{n++; next} n==1 && index($0,k":")==1 {sub(k":[ ]*",""); print; exit}' "$1"; }
# body without frontmatter
body() { awk '/^---$/{n++; next} n>=2' "$1"; }

for name in "${STAGES[@]}"; do
  file="agents/$name.agent.md"
  [[ -f "$file" ]] || { log "FAIL: missing $file"; exit 1; }

  model="$(field "$file" model)"
  tools="$(field "$file" tools)"
  skills="$(field "$file" skills | tr -d '[]' | tr ',' ' ')"

  prompt="$(body "$file")"
  for s in $skills; do
    [[ -f "skills/$s.md" ]] || { log "FAIL: $name needs skills/$s.md"; exit 1; }
    prompt+=$'\n\n---\n# Skill: '"$s"$'\n'"$(body "skills/$s.md")"
  done

  # --tools takes bare names; --allowedTools keeps the path/command patterns
  bare="$(echo "$tools" | sed -E 's/\([^)]*\)//g; s/ //g' | tr ',' '\n' | awk '!seen[$0]++' | paste -sd, -)"
  allowed="$(echo "$tools" | sed -E 's/, +/,/g')"

  cmd=(claude -p "Run your task now. Working directory: $(pwd). Reply with one short line when done."
    --model "$model"
    --append-system-prompt "$prompt"
    --permission-mode acceptEdits
    --tools "$bare"
    --allowedTools "$allowed"
    --max-budget-usd "$BUDGET"
    --setting-sources project
    --disable-slash-commands
    --no-session-persistence)

  log "== [$name] model=$model skills=[${skills:-none}] tools=$allowed"

  if (( DRY_RUN )); then
    printf '   claude -p "<task>" --model %q --append-system-prompt "<%d chars: agent body + skills>" --permission-mode acceptEdits --tools %q --allowedTools %q --max-budget-usd %q --setting-sources project --disable-slash-commands --no-session-persistence\n' \
      "$model" "${#prompt}" "$bare" "$allowed" "$BUDGET" | tee -a "$LOG"
    [[ -n "$(expected "$name")" ]] && log "   expects: $(expected "$name")"
    continue
  fi

  if ! "${cmd[@]}" 2>&1 | tee -a "$LOG"; then
    log "FAIL: stage $name stopped the pipeline"; exit 1
  fi
  if [[ "${PIPESTATUS[0]}" -ne 0 ]]; then
    log "FAIL: stage $name exited with an error"; exit 1
  fi
  out="$(expected "$name")"; if [[ -n "$out" && ! -s "$out" ]]; then
    log "FAIL: $name did not produce $out"; exit 1
  fi
  log "   ok: $name"
done

log "== pipeline finished"
