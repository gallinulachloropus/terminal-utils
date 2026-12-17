#!/usr/bin/env bash
# Builds ImageMagick's `magick` command with Emscripten, with JPEG, PNG, WebP
# and GIF support, into dist/imagemagick/magick.{js,wasm}. Also copies the
# licenses, ImageMagick's NOTICE file, the source tarballs and this script into
# dist/third-party/imagemagick/. Every image tool on the site shares this one
# binary, so it's downloaded once and cached.
#
# ImageMagick and the codec libraries are used unmodified. The build is 8 bits
# per channel without HDRI (4 bytes a pixel, like a browser canvas) and single
# threaded, so it needs no SharedArrayBuffer or cross-origin isolation.
#
# Requirements: emsdk (emcc, emcmake, emconfigure, emmake), cmake, curl, and
# pkg-config, which ImageMagick's configure needs to find the libraries
# (on macOS: brew install pkgconf).
set -euo pipefail

EMSCRIPTEN_VERSION=7.0.2
IMAGEMAGICK_VERSION=7.1.2-38
IMAGEMAGICK_SHA256=87b7fa4c3190143d77acf1ecf0006f2ac8b492bccbab018f7189ed0cc82e1605
ZLIB_VERSION=1.4
ZLIB_SHA256=02dd159783677a749c04adbdd02b55b8a2bcc7e054f51b76b549199a916ad584
LIBPNG_VERSION=1.6.59
LIBPNG_SHA256=86a3e4b501f7f50e392c4e456ea158893e9a595b1c63eb88c7bb9f6cf8772dad
LIBJPEG_TURBO_VERSION=3.2.2
LIBJPEG_TURBO_SHA256=6d47c2b56790451c118a7a5d6a905c7a0f0ca51ba7adeaf5321f576d95ed385a
LIBWEBP_VERSION=1.6.0
LIBWEBP_SHA256=e4ab7009bf0629fd11982d4c2aa83964cf244cffba7347ecd39019a9e38c4564
# When bumping a version, also update site/pages/licenses/index.html.

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$ROOT/wasm/imagemagick"
BUILD="$HERE/build"
PREFIX="$BUILD/prefix"
OUT="$ROOT/dist/imagemagick"
THIRD_PARTY="$ROOT/dist/third-party/imagemagick"
JOBS="$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 4)"

for tool in emcc emcmake emconfigure emmake cmake curl pkg-config; do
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

fetch zlib "$ZLIB_VERSION" "$ZLIB_SHA256" \
  "https://github.com/madler/zlib/releases/download/v$ZLIB_VERSION/zlib-$ZLIB_VERSION.tar.gz"
fetch libpng "$LIBPNG_VERSION" "$LIBPNG_SHA256" \
  "https://download.sourceforge.net/libpng/libpng-$LIBPNG_VERSION.tar.gz"
fetch libjpeg-turbo "$LIBJPEG_TURBO_VERSION" "$LIBJPEG_TURBO_SHA256" \
  "https://github.com/libjpeg-turbo/libjpeg-turbo/releases/download/$LIBJPEG_TURBO_VERSION/libjpeg-turbo-$LIBJPEG_TURBO_VERSION.tar.gz"
fetch libwebp "$LIBWEBP_VERSION" "$LIBWEBP_SHA256" \
  "https://storage.googleapis.com/downloads.webmproject.org/releases/webp/libwebp-$LIBWEBP_VERSION.tar.gz"
fetch ImageMagick "$IMAGEMAGICK_VERSION" "$IMAGEMAGICK_SHA256" \
  "https://github.com/ImageMagick/ImageMagick/archive/refs/tags/$IMAGEMAGICK_VERSION.tar.gz"

# Optimisation level for everything. -O2 runs up to 25% faster than -Os for
# about 4% more download. Delete build/ after changing it.
OPT="${OPT:--O2}"
CMAKE_OPT=(-DCMAKE_BUILD_TYPE=Release -DCMAKE_C_FLAGS_RELEASE="$OPT -DNDEBUG")

if [ ! -f "$PREFIX/lib/libz.a" ]; then
  echo "==> Building zlib"
  emcmake cmake -S "$BUILD/zlib-$ZLIB_VERSION" -B "$BUILD/zlib-build" \
    "${CMAKE_OPT[@]}" \
    -DCMAKE_INSTALL_PREFIX="$PREFIX" \
    -DZLIB_BUILD_SHARED=OFF \
    -DZLIB_BUILD_TESTING=OFF
  cmake --build "$BUILD/zlib-build" -j "$JOBS"
  cmake --install "$BUILD/zlib-build"
fi

if [ ! -f "$PREFIX/lib/libpng16.a" ]; then
  echo "==> Building libpng"
  emcmake cmake -S "$BUILD/libpng-$LIBPNG_VERSION" -B "$BUILD/libpng-build" \
    "${CMAKE_OPT[@]}" \
    -DCMAKE_INSTALL_PREFIX="$PREFIX" \
    -DZLIB_INCLUDE_DIR="$PREFIX/include" \
    -DZLIB_LIBRARY="$PREFIX/lib/libz.a" \
    -DPNG_SHARED=OFF \
    -DPNG_TESTS=OFF \
    -DPNG_TOOLS=OFF \
    -DPNG_HARDWARE_OPTIMIZATIONS=OFF
  cmake --build "$BUILD/libpng-build" -j "$JOBS"
  cmake --install "$BUILD/libpng-build"
fi

if [ ! -f "$PREFIX/lib/libjpeg.a" ]; then
  echo "==> Building libjpeg-turbo"
  emcmake cmake -S "$BUILD/libjpeg-turbo-$LIBJPEG_TURBO_VERSION" -B "$BUILD/libjpeg-turbo-build" \
    "${CMAKE_OPT[@]}" \
    -DCMAKE_INSTALL_PREFIX="$PREFIX" \
    -DCMAKE_INSTALL_LIBDIR=lib \
    -DENABLE_SHARED=OFF \
    -DWITH_SIMD=OFF \
    -DWITH_TURBOJPEG=OFF \
    -DWITH_TOOLS=OFF \
    -DWITH_TESTS=OFF
  cmake --build "$BUILD/libjpeg-turbo-build" -j "$JOBS"
  cmake --install "$BUILD/libjpeg-turbo-build"
fi

if [ ! -f "$PREFIX/lib/libwebp.a" ]; then
  echo "==> Building libwebp"
  # libwebpmux and libwebpdemux are kept for animated WebP.
  emcmake cmake -S "$BUILD/libwebp-$LIBWEBP_VERSION" -B "$BUILD/libwebp-build" \
    "${CMAKE_OPT[@]}" \
    -DCMAKE_INSTALL_PREFIX="$PREFIX" \
    -DCMAKE_INSTALL_LIBDIR=lib \
    -DBUILD_SHARED_LIBS=OFF \
    -DWEBP_ENABLE_SIMD=OFF \
    -DWEBP_USE_THREAD=OFF \
    -DWEBP_BUILD_ANIM_UTILS=OFF \
    -DWEBP_BUILD_CWEBP=OFF \
    -DWEBP_BUILD_DWEBP=OFF \
    -DWEBP_BUILD_GIF2WEBP=OFF \
    -DWEBP_BUILD_IMG2WEBP=OFF \
    -DWEBP_BUILD_VWEBP=OFF \
    -DWEBP_BUILD_WEBPINFO=OFF \
    -DWEBP_BUILD_WEBPMUX=OFF \
    -DWEBP_BUILD_EXTRAS=OFF
  cmake --build "$BUILD/libwebp-build" -j "$JOBS"
  cmake --install "$BUILD/libwebp-build"
fi

IM_SRC="$BUILD/ImageMagick-$IMAGEMAGICK_VERSION"
if [ ! -f "$IM_SRC/MagickCore/.libs/libMagickCore-7.Q8.a" ]; then
  echo "==> Configuring ImageMagick"
  # Q8 without HDRI: 8 bits per channel, 4 bytes a pixel. Zero configuration
  # builds ImageMagick's config files (colors, policy, ...) into the binary.
  # Only JPEG, PNG, WebP and zlib are enabled; everything else is off. GIF,
  # ICO, BMP and many others need no library. Ghostscript (PDF input) is AGPL
  # and stays off.
  # pkg-config settings are passed as arguments because emconfigure replaces
  # PKG_CONFIG_LIBDIR and clears PKG_CONFIG_PATH in the environment.
  (cd "$IM_SRC" && emconfigure ./configure --host=wasm32-unknown-emscripten --prefix=/usr \
    PKG_CONFIG_LIBDIR="$PREFIX/lib/pkgconfig" PKG_CONFIG_PATH= \
    CFLAGS="$OPT" CPPFLAGS="-I$PREFIX/include" LDFLAGS="-L$PREFIX/lib" \
    --disable-shared --enable-static \
    --with-quantum-depth=8 --disable-hdri \
    --disable-openmp --without-threads --disable-opencl --disable-largefile \
    --enable-zero-configuration --disable-installed --disable-docs --disable-deprecated \
    --without-modules --without-magick-plus-plus --without-perl --without-x \
    --with-jpeg --with-png --with-webp --with-zlib \
    --without-autotrace --without-bzlib --without-djvu --without-dmr --without-dps \
    --without-fftw --without-flif --without-fontconfig --without-fpx --without-freetype \
    --without-gslib --without-gvc --without-heic --without-jbig --without-jemalloc \
    --without-jxl --without-lcms --without-lqr --without-lzma --without-openexr \
    --without-openjp2 --without-pango --without-raqm --without-raw --without-rsvg \
    --without-tiff --without-uhdr --without-wmf --without-xml --without-zip --without-zstd)

  echo "==> Building ImageMagick"
  # configure always adds -fexceptions for GCC-like compilers. Emscripten
  # would then add C++ exception handling to this C code, which makes it larger
  # and slower, so make runs with the configured CFLAGS minus that flag.
  MAKE_CFLAGS="$(sed -n 's/^CFLAGS = //p' "$IM_SRC/Makefile" | sed 's/ -fexceptions//')"
  (cd "$IM_SRC" && emmake make -j "$JOBS" CFLAGS="$MAKE_CFLAGS" \
    MagickWand/libMagickWand-7.Q8.la utilities/magick.o)
fi

echo "==> Linking magick.wasm"
# Linked here rather than by ImageMagick's Makefile, for the browser settings
# below. Each run uses a fresh instance, like the toybox tools.
emcc "$OPT" \
  "$IM_SRC/utilities/magick.o" \
  "$IM_SRC/MagickWand/.libs/libMagickWand-7.Q8.a" \
  "$IM_SRC/MagickCore/.libs/libMagickCore-7.Q8.a" \
  "$PREFIX/lib/libjpeg.a" "$PREFIX/lib/libpng16.a" \
  "$PREFIX/lib/libwebpmux.a" "$PREFIX/lib/libwebpdemux.a" "$PREFIX/lib/libwebp.a" \
  "$PREFIX/lib/libsharpyuv.a" "$PREFIX/lib/libz.a" -lm \
  -o "$OUT/magick.js" \
  -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createMagick \
  -sENVIRONMENT=web,worker -sINVOKE_RUN=0 -sEXIT_RUNTIME=1 \
  -sALLOW_MEMORY_GROWTH=1 -sMAXIMUM_MEMORY=4GB -sSTACK_SIZE=1MB \
  -sFORCE_FILESYSTEM=1 -sEXPORTED_RUNTIME_METHODS=callMain,FS

echo "==> Copying third-party licenses, notices and sources"
# ImageMagick's license requires a copy of the license and the attribution
# notices from its NOTICE file with any redistribution.
cp "$IM_SRC/LICENSE" "$THIRD_PARTY/ImageMagick-LICENSE.txt"
cp "$IM_SRC/NOTICE" "$THIRD_PARTY/ImageMagick-NOTICE.txt"
cp "$BUILD/zlib-$ZLIB_VERSION/LICENSE" "$THIRD_PARTY/zlib-LICENSE.txt"
cp "$BUILD/libpng-$LIBPNG_VERSION/LICENSE" "$THIRD_PARTY/libpng-LICENSE.txt"
cp "$BUILD/libjpeg-turbo-$LIBJPEG_TURBO_VERSION/LICENSE.md" "$THIRD_PARTY/libjpeg-turbo-LICENSE.txt"
cp "$BUILD/libjpeg-turbo-$LIBJPEG_TURBO_VERSION/README.ijg" "$THIRD_PARTY/libjpeg-turbo-README.ijg.txt"
cp "$BUILD/libwebp-$LIBWEBP_VERSION/COPYING" "$THIRD_PARTY/libwebp-COPYING.txt"
cp "$BUILD/libwebp-$LIBWEBP_VERSION/PATENTS" "$THIRD_PARTY/libwebp-PATENTS.txt"
cp "$BUILD/ImageMagick-$IMAGEMAGICK_VERSION.tar.gz" "$BUILD/zlib-$ZLIB_VERSION.tar.gz" \
  "$BUILD/libpng-$LIBPNG_VERSION.tar.gz" "$BUILD/libjpeg-turbo-$LIBJPEG_TURBO_VERSION.tar.gz" \
  "$BUILD/libwebp-$LIBWEBP_VERSION.tar.gz" "$THIRD_PARTY/"
cp "$HERE/build.sh" "$THIRD_PARTY/"

echo "==> Done: $OUT/magick.js, $OUT/magick.wasm"
