#!/bin/bash
# Run in a clean checkout. Nothing in this script touches /Applications.
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ $(uname -sm) == "Darwin arm64" ]]
pnpm install --frozen-lockfile

# Upstream type-checks on Linux. macOS skips this Linux-only optional dependency,
# but the shared preload API imports its types. Extract only the locked declarations.
types=$(mktemp -d)
trap 'rm -rf "$types"' EXIT
version=$(sed -n "s/^  '@vencord\/venmic@\([0-9.]*\)':$/\1/p" pnpm-lock.yaml)
archive=$(npm pack --ignore-scripts --silent --pack-destination "$types" "@vencord/venmic@$version")
digest=$(openssl dgst -sha512 -binary "$types/$archive" | openssl base64 -A)
grep -F -A1 "'@vencord/venmic@$version':" pnpm-lock.yaml | grep -Fq "sha512-$digest"
mkdir -p node_modules/@vencord/venmic
tar -xf "$types/$archive" --strip-components 1 -C node_modules/@vencord/venmic package/lib/module.d.ts
printf '{"types":"lib/module.d.ts"}\n' > node_modules/@vencord/venmic/package.json

pnpm test
node --test scripts/test/voiceMenu.mjs
pnpm build
if grep -qE 'checkForUpdates\(|quitAndInstall\(' dist/js/main.js; then
    echo "Unexpected updater code in main bundle" >&2
    exit 1
fi
export CSC_IDENTITY_AUTO_DISCOVERY=false
pnpm exec electron-builder --mac dir --arm64 --publish never -c.mac.notarize=false "${@}"
app=dist/mac-arm64/vesktop.app
[[ $(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Contents/Info.plist") == dev.vencord.vesktop ]]
codesign --force --deep --sign - --entitlements build/entitlements.mac.plist "$app"
codesign --verify --deep --strict "$app"
