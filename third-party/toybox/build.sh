#!/usr/bin/env bash
# Builds a toybox with the commands below using Emscripten, into
# dist/toybox/toybox.{js,wasm}, and copies toybox's license, source tarball and
# our build files into dist/third-party/toybox/. Every toybox-based tool on the
# site shares this one binary, so it's downloaded once and cached.
#
# Toybox's source is used unmodified. The headers in compat/ fill in Linux
# APIs that Emscripten lacks and these commands don't use (see the comments in
# each).
#
# Requirements: emsdk (emcc), curl, and GNU sed for toybox's build scripts
# (on macOS: brew install gnu-sed). GNU sed is only a build tool; nothing from
# it ends up in the output.
set -euo pipefail

EMSCRIPTEN_VERSION=7.0.2
TOYBOX_VERSION=0.8.15
TOYBOX_SHA256=44e2bab43dfe2c171743297631ce558c6d9ed38b87a66fd751cef617574b375e
# When bumping the toybox version, also update site/pages/licenses/index.html.

# Toybox commands to include. Each adds only a few KB.
COMMANDS="sed sort uniq cut wc md5sum sha1sum sha224sum sha256sum sha384sum sha512sum"

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$ROOT/wasm/toybox"
BUILD="$HERE/build"
SRC="$BUILD/toybox-$TOYBOX_VERSION"
OUT="$ROOT/dist/toybox"
THIRD_PARTY="$ROOT/dist/third-party/toybox"

for tool in emcc curl cc; do
  command -v "$tool" >/dev/null || { echo "error: $tool not found on PATH" >&2; exit 1; }
done

EMCC_VERSION="$(emcc -dumpversion | sed 's/-.*//')"
if [ "$EMCC_VERSION" != "$EMSCRIPTEN_VERSION" ]; then
  echo "error: Emscripten $EMSCRIPTEN_VERSION required, found $EMCC_VERSION." >&2
  echo "Install it with emsdk:" >&2
  echo "  git clone https://github.com/emscripten-core/emsdk && cd emsdk" >&2
  echo "  ./emsdk install $EMSCRIPTEN_VERSION && ./emsdk activate $EMSCRIPTEN_VERSION && source ./emsdk_env.sh" >&2
  echo "Set EMSCRIPTEN_ALLOW_MISMATCH=1 to build anyway." >&2
  [ "${EMSCRIPTEN_ALLOW_MISMATCH:-}" = 1 ] || exit 1
fi

# Toybox's build scripts need GNU sed.
if command -v gsed >/dev/null; then
  export SED=gsed
elif sed --version 2>/dev/null | grep -q GNU; then
  export SED=sed
else
  echo "error: GNU sed is required to build toybox (macOS: brew install gnu-sed)" >&2
  exit 1
fi

mkdir -p "$BUILD" "$OUT" "$THIRD_PARTY"

TARBALL="$BUILD/toybox-$TOYBOX_VERSION.tar.gz"
if [ ! -f "$TARBALL" ]; then
  echo "==> Downloading toybox $TOYBOX_VERSION"
  curl -fL --retry 3 -o "$TARBALL.part" \
    "https://landley.net/toybox/downloads/toybox-$TOYBOX_VERSION.tar.gz"
  mv "$TARBALL.part" "$TARBALL"
fi
if ! echo "$TOYBOX_SHA256  $TARBALL" | shasum -a 256 -c --status; then
  echo "error: SHA-256 mismatch for $TARBALL (delete it to re-download)" >&2
  exit 1
fi
# Always build from a fresh copy: toybox writes generated files into its tree.
rm -rf "$SRC"
tar -xzf "$TARBALL" -C "$BUILD"

echo "==> Building toybox ($COMMANDS)"
# -D__linux__: Emscripten's libc is musl, as on Linux; toybox refuses to build
# for platforms it doesn't recognise.
export CC=emcc
export HOSTCC=cc
export CFLAGS="-D__linux__ -I$HERE/compat -include $HERE/compat/emscripten-compat.h"
# WORKERFS lets commands read a browser File in place, in chunks, so large
# files (checksums of downloads) aren't copied into memory first. It's
# exported because toybox links with -Os, which drops it as unused otherwise.
export LDFLAGS="-sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createToybox \
  -sENVIRONMENT=web,worker -sINVOKE_RUN=0 -sEXIT_RUNTIME=1 -sALLOW_MEMORY_GROWTH=1 \
  -sFORCE_FILESYSTEM=1 -sEXPORTED_RUNTIME_METHODS=callMain,FS,WORKERFS -lworkerfs.js"
export LDOPTIMIZE=" "            # Skip toybox's native dead-strip linker flags.
export STRIP=false NOSTRIP=1     # Nothing to strip; use the linker output as is.
# Start from no commands and switch on just the ones listed above.
for command in $COMMANDS; do
  echo "CONFIG_$(echo "$command" | tr '[:lower:]' '[:upper:]')=y"
done > "$BUILD/commands.config"
(cd "$SRC" && make allnoconfig KCONFIG_ALLCONFIG="$BUILD/commands.config" && make toybox)

cp "$SRC/generated/unstripped/toybox" "$OUT/toybox.js"
cp "$SRC/generated/unstripped/toybox.wasm" "$OUT/toybox.wasm"

echo "==> Copying third-party license and sources"
cp "$SRC/LICENSE" "$THIRD_PARTY/toybox-LICENSE.txt"
cp "$TARBALL" "$THIRD_PARTY/"
rm -rf "$THIRD_PARTY/compat"
cp -R "$HERE/compat" "$HERE/build.sh" "$THIRD_PARTY/"

echo "==> Done: $OUT/toybox.js, $OUT/toybox.wasm"
