// ImageMagick worker: runs one command at a time off the main thread, so a
// large image doesn't freeze the page (the page terminates this worker to cancel).
import { MagickProgram } from './magick-program.js';
// The DOM lib is used for compilation, so describe the worker scope by hand.
const scope = self;
const program = MagickProgram.load();
scope.onmessage = async (event) => {
    const { id, job } = event.data;
    try {
        const { output, stderr, exitCode } = await (await program).run(job);
        scope.postMessage({ id, ok: true, output, stderr, exitCode }, output ? [output.buffer] : []);
    }
    catch (err) {
        scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
    }
};
//# sourceMappingURL=worker.js.map