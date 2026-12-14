#!/usr/bin/env bash
# Stop hook (owner, 2026-12-13): when code changed, Claude can't end its reply until the
# type check and the unit tests pass. At most 3 blocks per reply; the third says to tell
# the owner TESTS FAILING, and the next stop is let through. Remembers the last green
# state in .claude/state/ (git-ignored), so an unchanged tree isn't tested twice.
set -u
# Without jq the input can't be read: let the reply end rather than block for ever.
if ! command -v jq >/dev/null 2>&1; then
  echo "require-green: jq is missing, so the test gate is off on this machine." >&2
  exit 0
fi
input=$(cat)
printf '%s' "$input" | jq -e . >/dev/null 2>&1 || exit 0
session=$(printf '%s' "$input" | jq -r '.session_id // "none"' | tr -cd 'A-Za-z0-9_-')
continuing=$(printf '%s' "$input" | jq -r '.stop_hook_active // false')

root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null)}"
cd "$root" || exit 0
state="$root/.claude/state"
mkdir -p "$state"
count_file="$state/blocks-$session"
green_file="$state/last-green"

# A new reply (not a continuation forced by this hook) starts the count again.
[ "$continuing" = "true" ] || echo 0 > "$count_file"
count=$(tr -cd '0-9' < "$count_file" 2>/dev/null); count=${count:-0}

code='\.(ts|tsx|js|jsx|mjs|cjs|sql|css|json)$'
head=$(git rev-parse HEAD 2>/dev/null || echo none)
# The state of the tree: HEAD, every change (new files listed one by one, with their contents).
untracked=$(git ls-files -o --exclude-standard -z | xargs -0 shasum 2>/dev/null | shasum | cut -c1-40)
key="$head $(git status --porcelain -uall | shasum | cut -c1-40) $(git diff HEAD | shasum | cut -c1-40) $untracked"
[ -f "$green_file" ] && [ "$(cat "$green_file")" = "$key" ] && exit 0

# Code files changed since the last green state (commits and the working tree).
last_head=$(cut -d' ' -f1 "$green_file" 2>/dev/null)
if [ -n "$last_head" ] && git cat-file -e "$last_head" 2>/dev/null; then
  committed=$(git diff --name-only "$last_head" HEAD)
else
  committed=$(git diff --name-only "$(git merge-base HEAD origin/main 2>/dev/null || echo HEAD)" HEAD)
fi
changed=$( { printf '%s\n' "$committed"; git status --porcelain -uall | cut -c4-; } | grep -E "$code" | grep -v '^\.claude/state/')
if [ -z "$changed" ]; then
  echo "$key" > "$green_file"
  exit 0
fi

# Stopped after 9 minutes (the hook itself is given 10): a hung test is a failure, said plainly.
out=$(perl -e 'alarm 540; exec @ARGV' sh -c 'npm run -s typecheck && npm test --silent' 2>&1)
status=$?
[ $status -eq 142 ] && out="The type check and tests didn't finish within 9 minutes (a test may be hanging).
$out"
if [ $status -eq 0 ]; then
  echo "$key" > "$green_file"
  echo 0 > "$count_file"
  exit 0
fi

count=$((count + 1))
echo "$count" > "$count_file"
if [ "$count" -gt 3 ]; then
  exit 0 # three tries were given: let the reply end (it must say TESTS FAILING)
fi
{
  echo "Tests or the type check fail after your code changes (try $count of 3). Fix them before finishing."
  [ "$count" -eq 3 ] && echo "This is the last try: if you can't fix it, tell the owner plainly: TESTS FAILING, with what fails."
  echo "---"
  detail=$(printf '%s\n' "$out" | grep -E "error|FAIL|×|Error|expected|Received|✗|didn't finish" | head -40)
  # Nothing matched (an npm or config problem): the last lines say what happened.
  [ -n "$detail" ] && printf '%s\n' "$detail" || printf '%s\n' "$out" | tail -40
} >&2
exit 2
