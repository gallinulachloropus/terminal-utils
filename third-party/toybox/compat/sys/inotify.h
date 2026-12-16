/* Emscripten has no inotify (file-change notifications, used by tail -f).
 * Toybox's shared library references it, but our commands never call it, so these
 * stubs only need to compile. They fail with ENOSYS if ever called. */
#pragma once
#include <errno.h>
#include <stdint.h>

#define IN_MODIFY 0x00000002

struct inotify_event {
  int wd;
  uint32_t mask, cookie, len;
  char name[];
};

static inline int inotify_init(void) { errno = ENOSYS; return -1; }
static inline int inotify_add_watch(int fd, const char *path, uint32_t mask) { errno = ENOSYS; return -1; }
static inline int inotify_rm_watch(int fd, int wd) { errno = ENOSYS; return -1; }
