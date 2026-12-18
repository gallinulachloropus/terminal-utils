import { shellQuote } from './shell-quote.js';
import { ToyboxRunner } from './toybox-runner.js';
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const RUN_DELAY_MS = 150;
/** sessionStorage key used to carry input text into an editor page. */
export const HANDOFF_KEY = 'tool-handoff-input';
const $ = (selector) => document.querySelector(selector);
/**
 * The shared part of every toybox-based page: input (typed or opened from a
 * file), live output, the equivalent command line, copy and download. Each
 * tool supplies a function that turns its form into a ToolCommand, and calls
 * watch() on its form controls.
 */
export class ToolPage {
    build;
    options;
    runner = new ToyboxRunner();
    input = $('#input');
    fileInput = $('#file-input');
    command = $('#command');
    copyButton = $('#copy-command');
    output = document.querySelector('#output');
    exitStatus = document.querySelector('#exit-status');
    notice = $('#notice');
    stderr = $('#stderr');
    downloadButton = document.querySelector('#download');
    editorLink = document.querySelector('#open-in-sed');
    inputName = 'input.txt';
    lastOutput = null;
    runTimer = 0;
    constructor(build, options) {
        this.build = build;
        this.options = options;
        // Keep text the browser restored on back/forward navigation.
        if (!this.input.value)
            this.input.value = options.sampleInput ?? '';
        this.watch(this.input);
        this.fileInput.addEventListener('change', () => {
            const file = this.fileInput.files?.[0];
            this.fileInput.value = '';
            if (file)
                void this.openFile(file);
        });
        this.copyButton.addEventListener('click', () => void this.copyCommand());
        this.downloadButton?.addEventListener('click', () => this.download());
        this.editorLink?.addEventListener('click', () => {
            try {
                sessionStorage.setItem(HANDOFF_KEY, this.input.value);
            }
            catch {
                // Too large or storage blocked; the editor opens with its sample text.
            }
        });
        this.scheduleRun(0);
    }
    /** Re-runs whenever any of these controls change. */
    watch(...elements) {
        for (const element of elements) {
            element.addEventListener('input', () => this.scheduleRun());
            element.addEventListener('change', () => this.scheduleRun());
        }
    }
    setInput(text, name = 'input.txt') {
        this.input.value = text;
        this.inputName = name;
        this.scheduleRun();
    }
    scheduleRun(delay = RUN_DELAY_MS) {
        window.clearTimeout(this.runTimer);
        this.runTimer = window.setTimeout(() => void this.run(), delay);
    }
    async run() {
        const command = this.build();
        this.showCommand(command);
        if (!('stages' in command)) {
            this.runner.cancel();
            this.show({ output: '', notice: 'notice' in command ? command.notice : '', error: 'error' in command ? command.error : '' });
            return;
        }
        const result = await this.runner.run(command.stages, new TextEncoder().encode(this.input.value));
        if (result.status !== 'cancelled')
            this.showResult(result, command.notice);
    }
    showCommand(command) {
        if (this.editorLink) {
            const url = 'editorUrl' in command ? command.editorUrl : undefined;
            this.editorLink.hidden = !url;
            if (url)
                this.editorLink.href = url;
        }
        if (!('stages' in command)) {
            this.command.textContent = `${this.options.program} …`;
            return;
        }
        // "./" so a name like "-notes.txt" isn't read as an option.
        const file = shellQuote(this.inputName.startsWith('-') ? `./${this.inputName}` : this.inputName);
        const stages = command.stages.length ? command.stages : [{ command: 'cat', args: [] }];
        this.command.textContent = stages
            .map((stage, i) => [stage.command, ...stage.args.map(shellQuote), ...(i === 0 ? [file] : [])].join(' '))
            .join(' | ');
    }
    showResult(result, notice) {
        switch (result.status) {
            case 'done':
                this.show({
                    output: result.stdout,
                    notice,
                    error: result.stderr.trimEnd(),
                    exitCode: result.exitCode,
                });
                break;
            case 'timeout': {
                const seconds = (this.runner.timeoutMs ?? 0) / 1000;
                const hint = this.options.timeoutHint ? ` ${this.options.timeoutHint}` : '';
                this.show({ output: '', error: `${this.options.program} was stopped after ${seconds} seconds.${hint}` });
                break;
            }
            case 'error':
                this.show({ output: '', error: result.message });
                break;
        }
    }
    show(state) {
        this.lastOutput = state.output === '' ? null : state.output;
        const text = state.output === '' ? '' : new TextDecoder().decode(state.output);
        if (this.output)
            this.output.textContent = text;
        this.options.renderOutput?.(state.output === '' ? null : text);
        this.notice.textContent = state.notice ?? '';
        this.notice.hidden = !state.notice;
        this.stderr.textContent = state.error ?? '';
        this.stderr.hidden = !state.error;
        if (this.exitStatus) {
            const shown = state.exitCode !== undefined && (state.exitCode !== 0 || this.options.showExitZero);
            this.exitStatus.textContent = shown ? `exit ${state.exitCode}` : '';
            this.exitStatus.classList.toggle('error', !!state.exitCode);
        }
        if (this.downloadButton)
            this.downloadButton.disabled = !this.lastOutput;
    }
    async openFile(file) {
        if (file.size > MAX_FILE_BYTES) {
            this.show({ output: '', error: `${file.name} is too large. Files up to 10 MB are supported.` });
            return;
        }
        this.setInput(await file.text(), file.name);
    }
    async copyCommand() {
        try {
            await navigator.clipboard.writeText(this.command.textContent ?? '');
            this.copyButton.textContent = 'Copied';
        }
        catch {
            this.copyButton.textContent = 'Copy failed';
        }
        window.setTimeout(() => (this.copyButton.textContent = 'Copy'), 1500);
    }
    download() {
        if (!this.lastOutput)
            return;
        const match = this.inputName.match(/^(.*?)(\.[^.]*)?$/);
        const url = URL.createObjectURL(new Blob([this.lastOutput], { type: 'text/plain' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `${match[1] || 'output'}${this.options.downloadSuffix}${match[2] ?? '.txt'}`;
        link.click();
        // Revoking immediately can cancel the download in some browsers.
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}
//# sourceMappingURL=tool-page.js.map