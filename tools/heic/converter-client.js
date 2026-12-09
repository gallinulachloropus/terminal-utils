/** Runs conversions in a background worker and matches each reply to its request. */
export class ConverterClient {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    pending = new Map();
    nextId = 1;
    constructor() {
        this.worker.onmessage = (event) => {
            const resolve = this.pending.get(event.data.id);
            this.pending.delete(event.data.id);
            resolve?.(event.data);
        };
        // Fires if the worker script itself fails (e.g. it can't be loaded). Fail
        // everything in flight rather than leaving it waiting forever.
        this.worker.onerror = (event) => {
            const error = event.message || 'The converter stopped unexpectedly';
            for (const [id, resolve] of this.pending)
                resolve({ id, ok: false, error });
            this.pending.clear();
        };
    }
    /** Transfers `data` to the worker, so the buffer is unusable afterwards. */
    convert(data, format, quality) {
        const id = this.nextId++;
        return new Promise((resolve) => {
            this.pending.set(id, resolve);
            const req = { id, data, format, quality };
            this.worker.postMessage(req, [data]);
        });
    }
}
//# sourceMappingURL=converter-client.js.map