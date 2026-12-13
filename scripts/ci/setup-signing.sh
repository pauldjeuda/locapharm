#!/usr/bin/env bash
# Prépare la signature Android à partir de secrets (jamais commités). Sans secrets : échec explicite.
set -euo pipefail
: "${ANDROID_KEYSTORE_B64:?secret ANDROID_KEYSTORE_B64 manquant (voir docs/RELEASE_CHECKLIST.md)}"
: "${ANDROID_KEYSTORE_PASSWORD:?manquant}" "${ANDROID_KEY_ALIAS:?manquant}" "${ANDROID_KEY_PASSWORD:?manquant}"
ks="$RUNNER_TEMP/locapharm.keystore"
echo "$ANDROID_KEYSTORE_B64" | base64 -d > "$ks"
{
  echo "storeFile=$ks"
  echo "storePassword=$ANDROID_KEYSTORE_PASSWORD"
  echo "keyAlias=$ANDROID_KEY_ALIAS"
  echo "keyPassword=$ANDROID_KEY_PASSWORD"
} > android/keystore.properties
chmod 600 android/keystore.properties
