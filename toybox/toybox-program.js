// Runs toybox commands, compiled to WebAssembly by wasm/toybox/build.sh.
/** Thrown when a command produces more output than we're willing to hold. */
export class OutputLimitError extends Error {
    constructor(limit, command) {
        super(`Output is larger than ${Math.round(limit / 1024 / 1024)} MB, so ${command} was stopped`);
    }
}
/** A growable byte buffer for collecting a stream one byte at a time. */
class ByteSink {
    limit;
    buffer = new Uint8Array(4096);
    length = 0;
    /** Set once the limit is hit. Checked after the run, because Emscripten
     * turns exceptions thrown here into write errors inside the command. */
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
                throw new Error('Output limit reached');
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
const FILES_DIR = '/files';
/**
 * Runs toybox commands. The WebAssembly module is compiled once; every run
 * gets a fresh instance, so no state carries over between runs.
 */
export class ToyboxProgram {
    factory;
    wasm;
    constructor(factory, wasm) {
        this.factory = factory;
        this.wasm = wasm;
    }
    /** Loads toybox.js and compiles toybox.wasm from next to this file. */
    static async load() {
        const wasmUrl = new URL('./toybox.wasm', import.meta.url);
        const [loader, wasm] = await Promise.all([
            import(new URL('./toybox.js', import.meta.url).href),
            WebAssembly.compileStreaming(fetch(wasmUrl)).catch(async () => 
            // Hosts that serve .wasm with the wrong MIME type can't stream.
            WebAssembly.compile(await (await fetch(wasmUrl)).arrayBuffer())),
        ]);
        return new ToyboxProgram(loader.default, wasm);
    }
    /** Runs one command with the input as a file named after its arguments. */
    async run(stage, input) {
        const stdout = new ByteSink(OUTPUT_LIMIT);
        const stderr = new ByteSink(OUTPUT_LIMIT);
        const module = await this.factory({
            thisProgram: stage.command,
            instantiateWasm: (imports, receive) => {
                void WebAssembly.instantiate(this.wasm, imports).then((instance) => receive(instance, this.wasm));
                return {};
            },
            // stdin is empty: commands read their input from a file.
            preRun: [(m) => m.FS.init(() => null, (b) => stdout.push(b), (b) => stderr.push(b))],
        });
        let path = INPUT_PATH;
        if (input instanceof File) {
            // Read the file in place, in chunks, rather than copying it into memory.
            module.FS.mkdir(FILES_DIR);
            module.FS.mount(module.WORKERFS, { files: [input] }, FILES_DIR);
            path = `${FILES_DIR}/${input.name}`;
        }
        else {
            module.FS.writeFile(INPUT_PATH, input);
        }
        const exitCode = module.callMain([...stage.args, path]);
        if (stdout.overflowed || stderr.overflowed)
            throw new OutputLimitError(OUTPUT_LIMIT, stage.command);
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
        let result = null;
        for (const stage of stages) {
            result = await this.run(stage, result ? result.stdout : input);
            if (result.exitCode !== 0)
                break;
        }
        return result ?? { stdout: input instanceof File ? new Uint8Array(await input.arrayBuffer()) : input, stderr: '', exitCode: 0 };
    }
}
//# sourceMappingURL=toybox-program.js.map