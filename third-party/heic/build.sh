#!/usr/bin/env bash
# Builds libde265 + libheif with Emscripten and links them with heic.c into
# dist/tools/heic/heic.{js,wasm}. Also copies the third-party licenses and source
# tarballs into dist/third-party/heic/ for LGPL compliance.
#
# Requirements: emsdk (emcc, emcmake), cmake, curl.
set -euo pipefail

EMSCRIPTEN_VERSION=7.0.2
LIBDE265_VERSION=1.0.16
LIBDE265_SHA256=b92beb6b53c346db9a8fae968d686ab706240099cdd5aff87777362d668b0de7
LIBHEIF_VERSION=1.20.2
LIBHEIF_SHA256=68ac9084243004e0ef3633f184eeae85d615fe7e4444373a0a21cebccae9d12a
# When bumping a library version, also update site/pages/licenses/index.html.

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BUILD="$ROOT/wasm/heic/build"
PREFIX="$BUILD/prefix"
OUT="$ROOT/dist/tools/heic"
THIRD_PARTY="$ROOT/dist/third-party/heic"
JOBS="$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 4)"

for tool in emcc emcmake cmake curl; do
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

mkdir -p "$BUILD" "$PREFIX" "$OUT" "$THIRD_PARTY"

fetch() { # name version sha256 url
  local tarball="$BUILD/$1-$2.tar.gz"
  if [ ! -f "$tarball" ]; then
    echo "==> Downloading $1 $2"
    curl -fL --retry 3 -o "$tarball.part" "$4"
    mv "$tarball.part" "$tarball"
  fi
  if ! echo "$3  $tarball" | shasum -a 256 -c --status; then
    echo "error: SHA-256 mismatch for $tarball (delete it to re-download)" >&2
    exit 1
  fi
  if [ ! -d "$BUILD/$1-$2" ]; then
    tar -xzf "$tarball" -C "$BUILD"
  fi
}

fetch libde265 "$LIBDE265_VERSION" "$LIBDE265_SHA256" \
  "https://github.com/strukturag/libde265/releases/download/v$LIBDE265_VERSION/libde265-$LIBDE265_VERSION.tar.gz"
fetch libheif "$LIBHEIF_VERSION" "$LIBHEIF_SHA256" \
  "https://github.com/strukturag/libheif/releases/download/v$LIBHEIF_VERSION/libheif-$LIBHEIF_VERSION.tar.gz"

if [ ! -f "$PREFIX/lib/libde265.a" ]; then
  echo "==> Building libde265"
  emcmake cmake -S "$BUILD/libde265-$LIBDE265_VERSION" -B "$BUILD/libde265-build" \
    -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_INSTALL_PREFIX="$PREFIX" \
    -DBUILD_SHARED_LIBS=OFF \
    -DENABLE_SDL=OFF \
    -DENABLE_DECODER=OFF \
    -DENABLE_ENCODER=OFF \
    -DDISABLE_SSE=ON
  cmake --build "$BUILD/libde265-build" -j "$JOBS"
  cmake --install "$BUILD/libde265-build"
fi

if [ ! -f "$PREFIX/lib/libheif.a" ]; then
  echo "==> Building libheif"
  # Only the libde265 (HEVC) decoder is enabled; every other codec is off.
  # __EMSCRIPTEN_STANDALONE_WASM__ skips libheif's embind JS API, which we don't use
  # (and which doesn't compile with current Emscripten).
  emcmake cmake -S "$BUILD/libheif-$LIBHEIF_VERSION" -B "$BUILD/libheif-build" \
    -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_INSTALL_PREFIX="$PREFIX" \
    -DCMAKE_CXX_FLAGS="-D__EMSCRIPTEN_STANDALONE_WASM__" \
    -DBUILD_SHARED_LIBS=OFF \
    -DBUILD_TESTING=OFF \
    -DENABLE_PLUGIN_LOADING=OFF \
    -DENABLE_MULTITHREADING_SUPPORT=OFF \
    -DWITH_EXAMPLES=OFF \
    -DWITH_GDK_PIXBUF=OFF \
    -DWITH_LIBDE265=ON \
    -DLIBDE265_INCLUDE_DIR="$PREFIX/include" \
    -DLIBDE265_LIBRARY="$PREFIX/lib/libde265.a" \
    -DWITH_X265=OFF \
    -DWITH_KVAZAAR=OFF \
    -DWITH_UVG266=OFF \
    -DWITH_VVDEC=OFF \
    -DWITH_VVENC=OFF \
    -DWITH_AOM_DECODER=OFF \
    -DWITH_AOM_ENCODER=OFF \
    -DWITH_DAV1D=OFF \
    -DWITH_RAV1E=OFF \
    -DWITH_SvtEnc=OFF \
    -DWITH_JPEG_DECODER=OFF \
    -DWITH_JPEG_ENCODER=OFF \
    -DWITH_OpenJPEG_DECODER=OFF \
    -DWITH_OpenJPEG_ENCODER=OFF \
    -DWITH_OPENJPH_ENCODER=OFF \
    -DWITH_OPENJPH_DECODER=OFF \
    -DWITH_FFMPEG_DECODER=OFF \
    -DWITH_OpenH264_DECODER=OFF \
    -DWITH_LIBSHARPYUV=OFF \
    -DWITH_UNCOMPRESSED_CODEC=OFF \
    -DWITH_HEADER_COMPRESSION=OFF
  cmake --build "$BUILD/libheif-build" -j "$JOBS"
  cmake --install "$BUILD/libheif-build"
fi

echo "==> Linking heic.wasm"
emcc -O3 -I "$PREFIX/include" -c "$ROOT/wasm/heic/heic.c" -o "$BUILD/heic.o"
# Link with em++ because libheif and libde265 are C++.
em++ -O3 \
  "$BUILD/heic.o" "$PREFIX/lib/libheif.a" "$PREFIX/lib/libde265.a" \
  -o "$OUT/heic.js" \
  -sMODULARIZE=1 \
  -sEXPORT_ES6=1 \
  -sENVIRONMENT=web,worker \
  -sALLOW_MEMORY_GROWTH=1 \
  -sMAXIMUM_MEMORY=4GB \
  -sEXPORTED_FUNCTIONS=_heic_decode,_heic_last_error,_malloc,_free \
  -sEXPORTED_RUNTIME_METHODS=HEAPU8,HEAP32,UTF8ToString

echo "==> Copying third-party licenses and sources"
cp "$BUILD/libheif-$LIBHEIF_VERSION/COPYING" "$THIRD_PARTY/libheif-COPYING.txt"
cp "$BUILD/libde265-$LIBDE265_VERSION/COPYING" "$THIRD_PARTY/libde265-COPYING.txt"
cp "$BUILD/libheif-$LIBHEIF_VERSION.tar.gz" "$BUILD/libde265-$LIBDE265_VERSION.tar.gz" "$THIRD_PARTY/"
cp "$ROOT/wasm/heic/heic.c" "$ROOT/wasm/heic/build.sh" "$THIRD_PARTY/"

echo "==> Done: $OUT/heic.js, $OUT/heic.wasm"
