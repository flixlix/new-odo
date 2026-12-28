#!/usr/bin/env bash
# Downloads Satoshi for the iOS app. It may be used in apps for free,
# but not redistributed, so it is not part of this repository. Without it the app uses the system font.
set -euo pipefail

fonts="$(cd "$(dirname "$0")/.." && pwd)/apps/ios/Odo/Resources/Fonts"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir -p "$fonts"

curl -fsSL 'https://api.fontshare.com/v2/fonts/download/satoshi' -o "$work/satoshi.zip"
unzip -q "$work/satoshi.zip" -d "$work/satoshi"
for weight in Regular Medium Bold; do
  find "$work/satoshi" -name "Satoshi-$weight.otf" -not -path '*__MACOSX*' -exec cp {} "$fonts/" \;
done

ls "$fonts"
