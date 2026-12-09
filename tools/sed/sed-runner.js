/**
 * Runs sed in a background worker, one pipeline at a time. Starting a new run
 * cancels the previous one, and a run that exceeds the timeout is stopped by
 * terminating the worker (WebAssembly can't be interrupted any other way).
 */
export class SedRunner {
    timeoutMs;
    worker = null;
    pending = null;
    nextId = 1;
    constructor(timeoutMs = 5000) {
        this.timeoutMs = timeoutMs;
    }
    run(stages, input) {
        // A run still in progress can't be interrupted, so replace its worker.
        this.cancel();
        const worker = (this.worker ??= this.createWorker());
        const id = this.nextId++;
        return new Promise((resolve) => {
            const timer = window.setTimeout(() => this.finish({ status: 'timeout' }, true), this.timeoutMs);
            this.pending = { id, resolve, timer };
            const req = { id, stages, input };
            worker.postMessage(req, [input.buffer]);
        });
    }
    /** Abandons the run in progress, if any. */
    cancel() {
        if (this.pending)
            this.finish({ status: 'cancelled' }, true);
    }
    createWorker() {
        const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
        worker.onmessage = (event) => {
            const res = event.data;
            if (res.id !== this.pending?.id)
                return; // A run we already gave up on.
            this.finish(res.ok
                ? { status: 'done', stdout: res.stdout, stderr: res.stderr, exitCode: res.exitCode }
                : { status: 'error', message: res.error });
        };
        worker.onerror = (event) => {
            this.finish({ status: 'error', message: event.message || 'sed stopped unexpectedly' }, true);
        };
        return worker;
    }
    finish(result, discardWorker = false) {
        const pending = this.pending;
        this.pending = null;
        if (discardWorker) {
            this.worker?.terminate();
            this.worker = null;
        }
        if (pending) {
            window.clearTimeout(pending.timer);
            pending.resolve(result);
        }
    }
}
//# sourceMappingURL=sed-runner.js.map