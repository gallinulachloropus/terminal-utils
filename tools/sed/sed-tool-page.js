import { shellQuote } from './sed-escape.js';
import { SedRunner } from './sed-runner.js';
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const RUN_DELAY_MS = 150;
/** sessionStorage key used to carry input text into the sed editor. */
export const HANDOFF_KEY = 'sed-editor-input';
const $ = (selector) => document.querySelector(selector);
/**
 * The shared part of every sed-based page: input (typed or opened from a
 * file), live output, the equivalent command line, copy and download. Each
 * tool supplies a function that turns its form into a SedCommand, and calls
 * watch() on its form controls.
 */
export class SedToolPage {
    build;
    runner = new SedRunner();
    input = $('#input');
    fileInput = $('#file-input');
    command = $('#command');
    copyButton = $('#copy-command');
    output = $('#output');
    exitStatus = $('#exit-status');
    notice = $('#notice');
    stderr = $('#stderr');
    downloadButton = $('#download');
    openInSed = document.querySelector('#open-in-sed');
    inputName = 'input.txt';
    lastOutput = null;
    runTimer = 0;
    constructor(build, sampleInput = '') {
        this.build = build;
        // Keep text the browser restored on back/forward navigation.
        if (!this.input.value)
            this.input.value = sampleInput;
        this.watch(this.input);
        this.fileInput.addEventListener('change', () => {
            const file = this.fileInput.files?.[0];
            this.fileInput.value = '';
            if (file)
                void this.openFile(file);
        });
        this.copyButton.addEventListener('click', () => void this.copyCommand());
        this.downloadButton.addEventListener('click', () => this.download());
        this.openInSed?.addEventListener('click', () => {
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
            this.showResult(result);
    }
    showCommand(command) {
        if (!('stages' in command)) {
            this.command.textContent = 'sed …';
            this.openInSed?.toggleAttribute('hidden', true);
            return;
        }
        const file = shellQuote(this.inputName);
        const stages = command.stages.length ? command.stages : [{ script: '', flags: [] }];
        this.command.textContent = stages
            .map((stage, i) => ['sed', ...stage.flags, shellQuote(stage.script), ...(i === 0 ? [file] : [])].join(' '))
            .join(' | ');
        // The editor takes a single script, so only offer it for one stage.
        if (this.openInSed) {
            const single = command.stages.length === 1 ? command.stages[0] : null;
            this.openInSed.hidden = !single;
            if (single) {
                const params = new URLSearchParams({ script: single.script, flags: single.flags.join(' ') });
                this.openInSed.href = `/tools/sed/?${params}`;
            }
        }
    }
    showResult(result) {
        switch (result.status) {
            case 'done':
                this.show({
                    output: result.stdout,
                    error: result.stderr.trimEnd(),
                    exitCode: result.exitCode,
                });
                break;
            case 'timeout':
                this.show({ output: '', error: 'sed was stopped after 5 seconds. Does the script loop forever?' });
                break;
            case 'error':
                this.show({ output: '', error: result.message });
                break;
        }
    }
    show(state) {
        this.lastOutput = state.output === '' ? null : state.output;
        this.output.textContent = state.output === '' ? '' : new TextDecoder().decode(state.output);
        this.notice.textContent = state.notice ?? '';
        this.notice.hidden = !state.notice;
        this.stderr.textContent = state.error ?? '';
        this.stderr.hidden = !state.error;
        this.exitStatus.textContent = state.exitCode === undefined ? '' : `exit ${state.exitCode}`;
        this.exitStatus.classList.toggle('error', !!state.exitCode);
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
        link.download = `${match[1] || 'output'}-edited${match[2] ?? '.txt'}`;
        link.click();
        // Revoking immediately can cancel the download in some browsers.
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}
//# sourceMappingURL=sed-tool-page.js.map