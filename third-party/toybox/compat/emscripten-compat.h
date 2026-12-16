/* Force-included into every toybox source file when building for Emscripten.
 *
 * WebAssembly has no kernel to make raw system calls to. Toybox's shared
 * library references syscall() for features our commands don't use (atomic file
 * swaps for mv, and a fast-copy path that is compiled out because Emscripten
 * doesn't define __NR_copy_file_range). This stub fails the way a kernel does
 * for an unsupported call, so any caller takes its normal error path. */
#pragma once
#include <errno.h>

#define SYS_renameat2 -1
static inline long syscall(long number, ...) { errno = ENOSYS; return -1; }
