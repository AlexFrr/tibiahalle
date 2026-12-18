#!/bin/bash
# Baut TibiaHalle-win32-x64 (Windows-exe). Benötigt: node, npm, Tibia.dat/Tibia.spr (10.98) in ./data
set -e
cd "$(dirname "$0")/.."
rm -rf build && mkdir -p build/src
cp -r shell/. build/src/ && (cd build/src && npm install --omit=dev)
cp -r game build/src/game && mkdir -p build/src/data && cp data/Tibia.dat data/Tibia.spr build/src/data/
npx @electron/packager build/src TibiaHalle --platform=win32 --arch=x64 --electron-version=33.4.11 --out=build/out --overwrite --no-prune
