/** Decodes HEIC with libheif compiled to WebAssembly. The module is fetched on first use. */
export class HeicWasmDecoder {
    modulePromise = null;
    async decode(data) {
        const mod = await this.load();
        const dataPtr = mod._malloc(data.byteLength);
        const dimsPtr = mod._malloc(8);
        try {
            mod.HEAPU8.set(new Uint8Array(data), dataPtr);
            const pixels = mod._heic_decode(dataPtr, data.byteLength, dimsPtr, dimsPtr + 4);
            if (!pixels) {
                throw new Error(mod.UTF8ToString(mod._heic_last_error()) || 'Could not decode image');
            }
            try {
                // Read HEAP views only after the call: memory growth replaces them.
                const width = mod.HEAP32[dimsPtr >> 2];
                const height = mod.HEAP32[(dimsPtr >> 2) + 1];
                const rgba = new Uint8ClampedArray(mod.HEAPU8.buffer, pixels, width * height * 4);
                const canvas = new OffscreenCanvas(width, height);
                canvas.getContext('2d').putImageData(new ImageData(rgba, width, height), 0, 0);
                return canvas;
            }
            finally {
                mod._free(pixels);
            }
        }
        finally {
            mod._free(dataPtr);
            mod._free(dimsPtr);
        }
    }
    load() {
        this.modulePromise ??= import(new URL('./heic.js', import.meta.url).href)
            .then((m) => m.default())
            .catch((err) => {
            this.modulePromise = null; // Allow a retry, e.g. after a network error.
            throw err;
        });
        return this.modulePromise;
    }
}
//# sourceMappingURL=heic-decoder.js.map