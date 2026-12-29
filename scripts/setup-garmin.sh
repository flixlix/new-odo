#!/usr/bin/env bash
# Gives the Vercel project its access to Ride with GPS, which passes rides on to Garmin and other bike computers.
# Create an API client first: https://ridewithgps.com/api/api_clients
set -euo pipefail

VERCEL_PROJECT="${VERCEL_PROJECT:-odo-web}"
VERCEL_TEAM="${VERCEL_TEAM:-flixlixs-projects}"

add() {
  npx -y vercel@69 env add "$1" --environment production,preview --sensitive --yes --force \
    --project "$VERCEL_PROJECT" --scope "$VERCEL_TEAM"
}

# Sign in first, so that no question of Vercel's ends up in a secret.
npx -y vercel@69 whoami

# What you paste is not shown.
read -rsp 'Client ID from Ride with GPS (not the API key): ' id && echo
read -rsp 'Client secret from Ride with GPS: ' secret && echo
if [[ -z "$id" || -z "$secret" ]]; then
  echo 'Both are needed, so nothing was changed.' >&2
  exit 1
fi
printf '%s' "$id" | add RIDE_WITH_GPS_CLIENT_ID
printf '%s' "$secret" | add RIDE_WITH_GPS_CLIENT_SECRET

echo 'Done. The next deployment uses them.'
