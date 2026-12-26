#!/usr/bin/env bash
# Puts the app as it is on the main build's branch next to the working copy, for the "Now" side.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf now && mkdir now
git -C "$(git rev-parse --show-toplevel)" archive "${1:-origin/flixlix/project-thread-47zz1y}:apps/web" src | tar x -C now
echo '{ "type": "module", "imports": { "#web/*": "./src/*" } }' > now/package.json
