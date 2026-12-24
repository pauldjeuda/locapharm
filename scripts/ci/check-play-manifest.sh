#!/usr/bin/env bash
# Contrôle le manifeste final (après fusion des modules) : la version Play ne doit ni demander ni préparer l'installation d'APK.
set -euo pipefail
cd "$(dirname "$0")/../../android/app/build/intermediates"
list="$(find . -path '*merged_manifest*' -name AndroidManifest.xml)"
play="$(grep -i '/play' <<<"$list" || true)"
[ -n "$play" ] || { echo "::error::manifeste de la version Play introuvable"; exit 1; }
while read -r f; do
  if grep -qE 'REQUEST_INSTALL_PACKAGES|cm\.locapharm\.app\.fileprovider' "$f"; then
    echo "::error::$f : installation d'APK présente dans la version Play"
    exit 1
  fi
  echo "ok : $f"
done <<<"$play"
github="$(grep -i '/github' <<<"$list" | head -1 || true)"
if [ -n "$github" ] && ! grep -q REQUEST_INSTALL_PACKAGES "$github"; then
  echo "::error::$github : la mise à jour intégrée de la version GitHub a perdu son autorisation"
  exit 1
fi
