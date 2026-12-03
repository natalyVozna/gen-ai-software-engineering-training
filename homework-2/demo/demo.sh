#!/usr/bin/env bash
# Demo: create -> import -> classify -> filter against a running API.
# Usage: ./demo/demo.sh            (API on http://localhost:3000)
#        BASE_URL=http://localhost:3100 ./demo/demo.sh
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000}"
FIXTURES="$(cd "$(dirname "$0")/../tests/fixtures" && pwd)"

json_field() {
  node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{const v=JSON.parse(s);console.log(process.argv.slice(1).reduce((o,k)=>o[k],v))})' "$@"
}

pretty() {
  node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>console.log(JSON.stringify(JSON.parse(s),null,2)))'
}

echo "== 0. Health check: $BASE_URL/health"
if ! curl -fsS "$BASE_URL/health"; then
  echo
  echo "The API is not reachable. Start it first: npm run dev (from homework-2/)" >&2
  exit 1
fi
echo

echo
echo "== 1. Create a ticket without a category or priority"
CREATED=$(curl -fsS -H 'Content-Type: application/json' "$BASE_URL/tickets" -d '{
  "customer_id": "DEMO-001",
  "customer_email": "demo.user@example.com",
  "customer_name": "Demo User",
  "subject": "Cannot log in",
  "description": "Critical: the login page rejects my password since this morning."
}')
echo "$CREATED" | pretty
TICKET_ID=$(echo "$CREATED" | json_field id)

echo
echo "== 2. Import the sample CSV (50 tickets) with auto-classification"
curl -fsS -F "file=@$FIXTURES/sample_tickets.csv" "$BASE_URL/tickets/import?auto_classify=true" | pretty

echo
echo "== 3. Classify the ticket created in step 1 (id $TICKET_ID)"
curl -fsS -X POST "$BASE_URL/tickets/$TICKET_ID/auto-classify" | pretty

echo
echo "== 4. Filter by category and priority"
FILTERED=$(curl -fsS "$BASE_URL/tickets?category=account_access&priority=urgent")
echo "$FILTERED" | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{const t=JSON.parse(s);console.log(`${t.length} tickets with category=account_access and priority=urgent`);for(const x of t.slice(0,5))console.log(`- ${x.id}  ${x.subject}`)})'

echo
echo "== 5. Total number of tickets"
curl -fsS "$BASE_URL/tickets" | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>console.log(JSON.parse(s).length))'
