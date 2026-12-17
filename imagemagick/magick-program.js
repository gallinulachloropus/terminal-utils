// Runs ImageMagick's magick command, compiled to WebAssembly by
// wasm/imagemagick/build.sh.
/**
 * Runs magick commands. The WebAssembly module is compiled once; every run
 * gets a fresh instance, so no memory or state carries over between runs.
 */
export class MagickProgram {
    factory;
    wasm;
    constructor(factory, wasm) {
        this.factory = factory;
        this.wasm = wasm;
    }
    /** Loads magick.js and compiles magick.wasm from next to this file. */
    static async load() {
        const wasmUrl = new URL('./magick.wasm', import.meta.url);
        const [loader, wasm] = await Promise.all([
            import(new URL('./magick.js', import.meta.url).href),
            WebAssembly.compileStreaming(fetch(wasmUrl)).catch(async () => 
            // Hosts that serve .wasm with the wrong MIME type can't stream.
            WebAssembly.compile(await (await fetch(wasmUrl)).arrayBuffer())),
        ]);
        return new MagickProgram(loader.default, wasm);
    }
    async run(job) {
        const stderr = [];
        const module = await new Promise((resolve, reject) => {
            this.factory({
                thisProgram: 'magick',
                print: () => { }, // Conversions write files, not stdout.
                printErr: (line) => stderr.push(line),
                instantiateWasm: (imports, receive) => {
                    WebAssembly.instantiate(this.wasm, imports).then((instance) => receive(instance, this.wasm), reject);
                    return {};
                },
            }).then(resolve, reject);
        });
        for (const input of job.inputs) {
            module.FS.writeFile(input.path, new Uint8Array(await input.file.arrayBuffer()));
        }
        const exitCode = module.callMain([...job.args]);
        let output = null;
        try {
            output = module.FS.readFile(job.outputPath);
        }
        catch {
            // No output file: the command failed, and stderr says why.
        }
        return { output, stderr: stderr.join('\n'), exitCode };
    }
}
//# sourceMappingURL=magick-program.js.map