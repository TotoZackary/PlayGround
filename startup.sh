#!/usr/bin/env bash
# Once-per-worker prerequisites for the Playwright-based capture step.
set -euo pipefail

now_ms() { date +%s%3N; }
timed() {
  local label="$1"
  shift
  local started
  started="$(now_ms)"
  local code=0
  "$@" || code=$?
  printf '[timing] %s: %d ms\n' "$label" "$(( $(now_ms) - started ))" >&2
  return "$code"
}

runtime="$HOME/.local/share/omgithub-playwright"

# The capture helper uses the Playwright library, which may not be present on a fresh worker.
if [[ ! -f "$runtime/node_modules/playwright/package.json" ]]; then
  timed "install playwright package" mkdir -p "$runtime"
  timed "install playwright package" npm install --prefix "$runtime" --no-save --no-package-lock @playwright/cli@0.1.19 playwright
fi

# Idempotent: returns quickly when the pinned Chromium is already present.
if command -v playwright-cli >/dev/null 2>&1; then
  timed "ensure chromium" playwright-cli install-browser chromium
fi
