#!/usr/bin/env bash
set -euo pipefail

OS_NAME="$(uname -s)"
if [[ "$OS_NAME" != "Darwin" ]]; then
  echo "Skipping macOS EventKit helper build on non-macOS host ($OS_NAME)."
  exit 0
fi

if ! command -v swiftc >/dev/null 2>&1; then
  echo "swiftc not found; skipping native EventKit helper build."
  exit 0
fi

mkdir -p native/macos/bin
swiftc -O \
  -framework EventKit \
  -framework Foundation \
  -framework AppKit \
  native/macos/eka-eventkit.swift \
  -o native/macos/bin/eka-eventkit

chmod +x native/macos/bin/eka-eventkit
echo "Built native/macos/bin/eka-eventkit"
