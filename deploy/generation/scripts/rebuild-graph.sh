#!/usr/bin/env bash
set -euo pipefail

# Weekly OSM (+ DEM when rebuilding elevation) refresh for ADR-0005.
# Keeps last-good graph-cache if the rebuild fails.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="${GRAPH_DATA_DIR:-"$ROOT_DIR/data"}"
CACHE_DIR="$DATA_DIR/graph-cache"
LAST_GOOD_DIR="$DATA_DIR/graph-cache.last-good"
STAGING_DIR="$DATA_DIR/graph-cache.staging"
OSM_URL="${OSM_PBF_URL:-https://download.geofabrik.de/europe/portugal-latest.osm.pbf}"
OSM_FILE="$DATA_DIR/portugal-latest.osm.pbf"

mkdir -p "$DATA_DIR"

echo "[rebuild-graph] downloading OSM extract"
curl -fsSL "$OSM_URL" -o "$OSM_FILE.partial"
mv "$OSM_FILE.partial" "$OSM_FILE"

if [[ -d "$CACHE_DIR" ]]; then
  rm -rf "$LAST_GOOD_DIR"
  cp -a "$CACHE_DIR" "$LAST_GOOD_DIR"
fi

rm -rf "$STAGING_DIR"
mkdir -p "$STAGING_DIR"

echo "[rebuild-graph] building staging graph (operator runs GraphHopper import against $OSM_FILE → $STAGING_DIR)"
# Intentionally leaves the import command to the host GH image/flags so DEM/GLO-30
# wiring can evolve without contradicting last-good retention below.
if ! "${GRAPHHOPPER_IMPORT_CMD:-false}"; then
  echo "[rebuild-graph] import failed or unset; restoring last-good cache" >&2
  if [[ -d "$LAST_GOOD_DIR" ]]; then
    rm -rf "$CACHE_DIR"
    cp -a "$LAST_GOOD_DIR" "$CACHE_DIR"
    exit 1
  fi
  echo "[rebuild-graph] no last-good cache available" >&2
  exit 1
fi

rm -rf "$CACHE_DIR"
mv "$STAGING_DIR" "$CACHE_DIR"
echo "[rebuild-graph] promoted staging graph to current cache"
