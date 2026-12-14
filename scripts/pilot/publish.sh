#!/usr/bin/env bash
# Publish only the explicitly named public output, never raw request bodies or inventory.
set -euo pipefail
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add -- "$@"
if git diff --cached --quiet; then exit 0; fi
git commit -m 'data: actualitza preus públics del Magatzem'
for attempt in 1 2 3; do
  git pull --rebase origin main
  if git push origin HEAD:main; then exit 0; fi
  sleep "$attempt"
done
exit 1
