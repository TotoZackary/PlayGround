#!/usr/bin/env bash
# Install, build, publish deployment metadata, and serve the built app in the foreground.
set -euo pipefail

PROJECT_DIR="/home/runner/work/PlayGround/PlayGround"
cd "$PROJECT_DIR"

PORT="${PORT:-3000}"
export PORT
WEB_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
DIST_DIR="$PROJECT_DIR/dist"
DEPLOYMENT_FILE="$WEB_DIR/deployment-output.json"
DEPENDENCY_STAMP="$WEB_DIR/project-dependencies"

now_ms() { date +%s%3N; }

# Run one command and print its wall-clock duration even when it fails.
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

timed "prepare metadata directory" mkdir -p "$WEB_DIR" "$DIST_DIR"

# Reinstall only when the dependency manifests change.
manifest_hash="$(cat package.json package-lock.json 2>/dev/null | sha256sum | cut -d' ' -f1)"
installed_hash=""
[[ ! -f "$DEPENDENCY_STAMP" ]] || installed_hash="$(cat "$DEPENDENCY_STAMP")"
if [[ ! -f node_modules/vite/bin/vite.js || "$manifest_hash" != "$installed_hash" ]]; then
  if [[ -f package-lock.json ]]; then
    timed "npm ci" npm ci --no-audit --no-fund
  else
    timed "npm install" npm install --no-audit --no-fund
  fi
  printf '%s' "$manifest_hash" > "$DEPENDENCY_STAMP"
else
  echo '[timing] npm ci: skipped (dependencies unchanged)' >&2
fi

timed "vite build" node "$PROJECT_DIR/node_modules/vite/bin/vite.js" build --base ./
[[ -f "$DIST_DIR/index.html" ]] || { echo "Build did not produce $DIST_DIR/index.html" >&2; exit 1; }

timed "write deployment-output.json" printf '{"project":"%s","directory":"%s"}' "$PROJECT_DIR" "$DIST_DIR" > "$DEPLOYMENT_FILE"
echo "[start] serving $DIST_DIR on 0.0.0.0:$PORT" >&2

# Keep the static preview in the foreground so the controller owns the process.
exec node "$PROJECT_DIR/node_modules/vite/bin/vite.js" preview \
  --host 0.0.0.0 \
  --port "$PORT" \
  --strictPort
