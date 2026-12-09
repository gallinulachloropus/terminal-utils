// Conversion worker: decodes HEIC (natively when the browser can, otherwise
// with libheif compiled to WebAssembly) and re-encodes with OffscreenCanvas.
import { HeicWasmDecoder } from './heic-decoder.js';
// The DOM lib is used for compilation, so describe the worker scope by hand.
const scope = self;
const wasmDecoder = new HeicWasmDecoder();
async function decodeNative(data) {
    let bitmap;
    try {
        bitmap = await createImageBitmap(new Blob([data]));
    }
    catch {
        return null; // Browser can't decode HEIC (everything except Safari).
    }
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    bitmap.close();
    return canvas;
}
async function convert(req) {
    let decoder = 'native';
    let canvas = await decodeNative(req.data);
    if (!canvas) {
        decoder = 'wasm';
        canvas = await wasmDecoder.decode(req.data);
    }
    if (req.format === 'image/jpeg') {
        // JPEG has no alpha channel; put transparent areas on white, not black.
        const ctx = canvas.getContext('2d');
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    const blob = await canvas.convertToBlob({ type: req.format, quality: req.quality });
    if (blob.type !== req.format) {
        // Browsers silently fall back to PNG for formats they can't encode.
        throw new Error(`This browser cannot encode ${req.format}`);
    }
    return { id: req.id, ok: true, blob, width: canvas.width, height: canvas.height, decoder };
}
// Handle one file at a time so large images don't stack up in memory.
let queue = Promise.resolve();
scope.onmessage = (event) => {
    const req = event.data;
    queue = queue.then(async () => {
        try {
            scope.postMessage(await convert(req));
        }
        catch (err) {
            scope.postMessage({ id: req.id, ok: false, error: err instanceof Error ? err.message : String(err) });
        }
    });
};
//# sourceMappingURL=worker.js.map