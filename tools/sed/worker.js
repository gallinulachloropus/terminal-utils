// sed worker: runs one script at a time off the main thread, so a slow or
// endless script can't freeze the page (the page terminates this worker).
import { SedProgram } from './sed-program.js';
// The DOM lib is used for compilation, so describe the worker scope by hand.
const scope = self;
const program = SedProgram.load();
scope.onmessage = async (event) => {
    const { id, stages, input } = event.data;
    try {
        const { stdout, stderr, exitCode } = await (await program).runPipeline(stages, input);
        scope.postMessage({ id, ok: true, stdout, stderr, exitCode }, [stdout.buffer]);
    }
    catch (err) {
        scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
    }
};
//# sourceMappingURL=worker.js.map