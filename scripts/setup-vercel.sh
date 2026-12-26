#!/usr/bin/env bash
# Gives the Vercel project the two secrets it needs. Neon and Vercel ask you to sign in if you have not yet.
# The secrets go straight from one to the other and are never shown or saved on this computer.
set -euo pipefail

NEON_PROJECT="${NEON_PROJECT:-morning-bar-30460849}"
VERCEL_PROJECT="${VERCEL_PROJECT:-odo-web}"
VERCEL_TEAM="${VERCEL_TEAM:-flixlixs-projects}"

neon() { npx -y neonctl@9 "$@"; }
vercel() { npx -y vercel@69 "$@" --project "$VERCEL_PROJECT" --scope "$VERCEL_TEAM"; }
add() { vercel env add "$1" --environment production,preview --sensitive --yes "${@:2}"; }

# Sign in first, so that no question of theirs ends up in a secret.
neon me
npx -y vercel@69 whoami
existing="$(vercel env ls)"

# Neon takes a few seconds, and Vercel does not wait for a value that comes late. So ask first, then pass it on.
database_url="$(neon connection-string --project-id "$NEON_PROJECT" --pooled | tr -d '[:space:]')"
if [[ "$database_url" != postgres*://* ]]; then
  echo 'Neon did not answer with a database address, so nothing was changed.' >&2
  exit 1
fi
printf '%s' "$database_url" | add DATABASE_URL --force
unset database_url

if grep -q BETTER_AUTH_SECRET <<<"$existing"; then
  echo 'BETTER_AUTH_SECRET is already set. It stays, as a new one would sign everyone out.'
else
  openssl rand -base64 32 | tr -d '\n' | add BETTER_AUTH_SECRET
fi

listed="$(vercel env ls)"
for name in DATABASE_URL BETTER_AUTH_SECRET; do
  if ! grep -q "$name" <<<"$listed"; then
    echo "$name did not arrive at Vercel. Nothing else needs undoing, please tell Claude." >&2
    exit 1
  fi
done

echo 'Done. The next deployment uses them.'
