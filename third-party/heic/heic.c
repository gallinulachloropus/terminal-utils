// Thin C wrapper around libheif, compiled to WebAssembly with Emscripten.
//
// Exposes a single decode entry point that returns the primary image as a
// tightly packed 8-bit RGBA buffer. The caller owns the returned buffer and
// must release it with free().

#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#include <emscripten/emscripten.h>
#include <libheif/heif.h>

static char last_error[256];
static int initialized = 0;

static void set_error(const char *msg) {
  strncpy(last_error, msg ? msg : "unknown error", sizeof last_error - 1);
  last_error[sizeof last_error - 1] = '\0';
}

EMSCRIPTEN_KEEPALIVE
const char *heic_last_error(void) { return last_error; }

// Decodes the primary image of a HEIC/HEIF file held in memory.
// On success returns a malloc'd RGBA buffer of width * height * 4 bytes and
// writes the dimensions to out_width / out_height. On failure returns NULL;
// call heic_last_error() for a description.
EMSCRIPTEN_KEEPALIVE
uint8_t *heic_decode(const uint8_t *data, size_t len, int32_t *out_width,
                     int32_t *out_height) {
  struct heif_context *ctx = NULL;
  struct heif_image_handle *handle = NULL;
  struct heif_image *img = NULL;
  uint8_t *result = NULL;
  struct heif_error err;

  last_error[0] = '\0';

  if (!initialized) {
    heif_init(NULL);
    initialized = 1;
  }

  ctx = heif_context_alloc();
  if (!ctx) {
    set_error("out of memory");
    return NULL;
  }

  err = heif_context_read_from_memory_without_copy(ctx, data, len, NULL);
  if (err.code != heif_error_Ok) {
    set_error(err.message);
    goto done;
  }

  err = heif_context_get_primary_image_handle(ctx, &handle);
  if (err.code != heif_error_Ok) {
    set_error(err.message);
    goto done;
  }

  // Default decoding options apply the file's rotation/mirroring transforms,
  // so the output is already in display orientation.
  err = heif_decode_image(handle, &img, heif_colorspace_RGB,
                          heif_chroma_interleaved_RGBA, NULL);
  if (err.code != heif_error_Ok) {
    set_error(err.message);
    goto done;
  }

  int width = heif_image_get_width(img, heif_channel_interleaved);
  int height = heif_image_get_height(img, heif_channel_interleaved);
  int stride = 0;
  const uint8_t *plane =
      heif_image_get_plane_readonly(img, heif_channel_interleaved, &stride);
  if (!plane || width <= 0 || height <= 0) {
    set_error("decoded image has no pixel data");
    goto done;
  }

  size_t row_bytes = (size_t)width * 4;
  result = malloc(row_bytes * (size_t)height);
  if (!result) {
    set_error("out of memory");
    goto done;
  }

  // libheif may pad rows; copy into a tightly packed buffer for ImageData.
  for (int y = 0; y < height; y++) {
    memcpy(result + (size_t)y * row_bytes, plane + (size_t)y * stride,
           row_bytes);
  }
  *out_width = width;
  *out_height = height;

done:
  if (img) heif_image_release(img);
  if (handle) heif_image_handle_release(handle);
  heif_context_free(ctx);
  return result;
}
