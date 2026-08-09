#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
DATA="$ROOT/data"
PBF="$DATA/portugal-latest.osm.pbf"
URL="${PORTUGAL_OSM_URL:-https://download.geofabrik.de/europe/portugal-latest.osm.pbf}"

mkdir -p "$DATA"

if [[ -f "$PBF" ]] && [[ "${FORCE_FETCH:-0}" != "1" ]]; then
  printf 'Already have %s (set FORCE_FETCH=1 to re-download)\n' "$PBF"
  exit 0
fi

printf 'Downloading %s\n' "$URL"
curl -fL --progress-bar -o "$PBF.partial" "$URL"
mv "$PBF.partial" "$PBF"
printf 'Saved %s\n' "$PBF"
