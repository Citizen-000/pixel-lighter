#!/usr/bin/env sh
# Checks, tests, lints, and builds Pixel Lighter (native CLI+MCP + WASM) with Blood 0.0.30.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
BLOOD_BIN="${BLOOD:-blood}"

cd "$ROOT"
mkdir -p bin web

echo "[1/5] blood check..."
"$BLOOD_BIN" check --all-errors

echo "[2/5] blood test..."
"$BLOOD_BIN" test

echo "[3/5] blood lint..."
"$BLOOD_BIN" lint

echo "[4/5] building native CLI + MCP -> bin/lighter..."
BLOOD_CPU=native "$BLOOD_BIN" build lighter.cli.main -o bin/lighter

echo "[5/5] building WASM module -> web/lighter.wasm..."
BLOOD_CPU= "$BLOOD_BIN" build lighter.web --target wasm32-unknown-unknown --emit cdylib -o web/lighter.wasm

ls -lh bin/lighter web/lighter.wasm
