#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
command -v ares-package >/dev/null || { echo 'Установите @webos-tools/cli для сборки IPK.' >&2; exit 1; }
bash check.sh
mkdir -p dist
stage=$(mktemp -d "${TMPDIR:-/tmp}/luch-build.XXXXXXXX")
trap 'rm -r -- "$stage"' EXIT
cp -R tube/app tube/service "$stage/"
tar -xzf vendor/runtime-armv7.tar.gz -C "$stage/service"
chmod +x "$stage/service/xray"
ares-package "$stage/app" "$stage/service" -o "$PWD/dist"
