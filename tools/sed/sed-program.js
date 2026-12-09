// Runs toybox sed, compiled to WebAssembly by wasm/sed/build.sh.
/** Thrown when a script produces more output than we're willing to hold. */
export class OutputLimitError extends Error {
    constructor(limit) {
        super(`Output is larger than ${Math.round(limit / 1024 / 1024)} MB, so sed was stopped`);
    }
}
/** A growable byte buffer for collecting a stream one byte at a time. */
class ByteSink {
    limit;
    buffer = new Uint8Array(4096);
    length = 0;
    /** Set once the limit is hit. Checked after the run, because Emscripten
     * turns exceptions thrown here into write errors inside sed. */
    overflowed = false;
    constructor(limit) {
        this.limit = limit;
    }
    push(byte) {
        if (byte === null)
            return; // Flush signal; nothing is buffered elsewhere.
        if (this.length === this.buffer.length) {
            if (this.length >= this.limit) {
                this.overflowed = true;
                throw new OutputLimitError(this.limit);
            }
            const bigger = new Uint8Array(this.buffer.length * 2);
            bigger.set(this.buffer);
            this.buffer = bigger;
        }
        this.buffer[this.length++] = byte;
    }
    bytes() {
        return this.buffer.slice(0, this.length);
    }
}
const OUTPUT_LIMIT = 16 * 1024 * 1024;
const INPUT_PATH = '/input';
/**
 * Runs sed scripts. The WebAssembly module is compiled once; every run gets a
 * fresh instance, so no state carries over between runs.
 */
export class SedProgram {
    factory;
    wasm;
    constructor(factory, wasm) {
        this.factory = factory;
        this.wasm = wasm;
    }
    /** Loads sed.js and compiles sed.wasm from next to this file. */
    static async load() {
        const wasmUrl = new URL('./sed.wasm', import.meta.url);
        const [loader, wasm] = await Promise.all([
            import(new URL('./sed.js', import.meta.url).href),
            WebAssembly.compileStreaming(fetch(wasmUrl)).catch(async () => 
            // Hosts that serve .wasm with the wrong MIME type can't stream.
            WebAssembly.compile(await (await fetch(wasmUrl)).arrayBuffer())),
        ]);
        return new SedProgram(loader.default, wasm);
    }
    async run(script, flags, input) {
        const stdout = new ByteSink(OUTPUT_LIMIT);
        const stderr = new ByteSink(OUTPUT_LIMIT);
        const module = await this.factory({
            instantiateWasm: (imports, receive) => {
                void WebAssembly.instantiate(this.wasm, imports).then((instance) => receive(instance, this.wasm));
                return {};
            },
            // stdin is empty: sed reads its input from a file.
            preRun: [(m) => m.FS.init(() => null, (b) => stdout.push(b), (b) => stderr.push(b))],
        });
        module.FS.writeFile(INPUT_PATH, input);
        const exitCode = module.callMain([...flags, '-e', script, INPUT_PATH]);
        if (stdout.overflowed || stderr.overflowed)
            throw new OutputLimitError(OUTPUT_LIMIT);
        return {
            stdout: stdout.bytes(),
            stderr: new TextDecoder().decode(stderr.bytes()),
            exitCode,
        };
    }
    /**
     * Runs stages as a pipeline, each reading the previous stage's output.
     * Stops at the first stage that fails, like `set -o pipefail`.
     */
    async runPipeline(stages, input) {
        let result = { stdout: input, stderr: '', exitCode: 0 };
        for (const stage of stages) {
            result = await this.run(stage.script, stage.flags, result.stdout);
            if (result.exitCode !== 0)
                break;
        }
        return result;
    }
}
//# sourceMappingURL=sed-program.js.map