import { shellQuote } from '../../toybox/shell-quote.js';
import { ToyboxRunner } from '../../toybox/toybox-runner.js';
const $ = (selector) => document.querySelector(selector);
/** Each algorithm's toybox command and the length of its hex digest. */
const ALGORITHMS = {
    sha256: { name: 'SHA-256', command: 'sha256sum', length: 64 },
    sha512: { name: 'SHA-512', command: 'sha512sum', length: 128 },
    sha384: { name: 'SHA-384', command: 'sha384sum', length: 96 },
    sha224: { name: 'SHA-224', command: 'sha224sum', length: 56 },
    sha1: { name: 'SHA-1', command: 'sha1sum', length: 40 },
    md5: { name: 'MD5', command: 'md5sum', length: 32 },
};
/** Longest text shown inline as printf '%s' '…' in the command line. */
const MAX_INLINE_TEXT = 200;
const TEXT_DELAY_MS = 150;
/**
 * Calculates a checksum of a file (read in place, so large files work) or of
 * typed text, and compares it with an expected checksum.
 */
class ChecksumPage {
    runner = new ToyboxRunner(null);
    sourceInputs = Array.from(document.querySelectorAll('input[name="source"]'));
    filePanel = $('#file-panel');
    textPanel = $('#text-panel');
    dropZone = $('#drop-zone');
    fileInput = $('#file-input');
    fileInfo = $('#file-info');
    text = $('#text');
    algorithm = $('#algorithm');
    hash = $('#hash');
    status = $('#hash-status');
    cancelButton = $('#cancel');
    copyHashButton = $('#copy-hash');
    expected = $('#expected');
    match = $('#match');
    command = $('#command');
    copyCommandButton = $('#copy-command');
    file = null;
    /** Increases with every run, so results of replaced runs are ignored. */
    runId = 0;
    result = '';
    textTimer = 0;
    elapsedTimer = 0;
    constructor() {
        for (const input of this.sourceInputs)
            input.addEventListener('change', () => this.update());
        this.fileInput.addEventListener('change', () => {
            const file = this.fileInput.files?.[0];
            this.fileInput.value = '';
            if (file)
                this.setFile(file);
        });
        this.dropZone.addEventListener('dragover', (event) => {
            event.preventDefault();
            this.dropZone.classList.add('dragging');
        });
        this.dropZone.addEventListener('dragleave', () => this.dropZone.classList.remove('dragging'));
        this.dropZone.addEventListener('drop', (event) => {
            event.preventDefault();
            this.dropZone.classList.remove('dragging');
            const file = event.dataTransfer?.files[0];
            if (file)
                this.setFile(file);
        });
        this.text.addEventListener('input', () => {
            window.clearTimeout(this.textTimer);
            this.textTimer = window.setTimeout(() => this.update(), TEXT_DELAY_MS);
        });
        this.algorithm.addEventListener('change', () => this.update());
        this.expected.addEventListener('input', () => this.onExpectedInput());
        this.cancelButton.addEventListener('click', () => this.runner.cancel());
        this.copyHashButton.addEventListener('click', () => this.copy(this.result, this.copyHashButton));
        this.copyCommandButton.addEventListener('click', () => this.copy(this.command.textContent ?? '', this.copyCommandButton));
        this.update();
    }
    get source() {
        return this.sourceInputs.find((input) => input.checked)?.value === 'text' ? 'text' : 'file';
    }
    get selected() {
        return ALGORITHMS[this.algorithm.value] ?? ALGORITHMS.sha256;
    }
    setFile(file) {
        this.file = file;
        this.fileInfo.textContent = `${file.name} (${formatSize(file.size)})`;
        this.fileInfo.hidden = false;
        this.update();
    }
    /** Recalculates for the current source and algorithm. */
    async update() {
        const source = this.source;
        this.filePanel.hidden = source !== 'file';
        this.textPanel.hidden = source !== 'text';
        const { command } = this.selected;
        let input;
        if (source === 'file') {
            if (!this.file) {
                this.runId++;
                this.runner.cancel();
                this.command.textContent = `${command} …`;
                this.showResult('', 'Choose a file to calculate its checksum.');
                return;
            }
            input = this.file;
            this.command.textContent = `${command} ${shellQuote(this.file.name)}`;
        }
        else {
            input = new TextEncoder().encode(this.text.value);
            this.command.textContent = this.text.value.length <= MAX_INLINE_TEXT
                ? `printf '%s' ${shellQuote(this.text.value)} | ${command}`
                : `${command} input.txt`;
        }
        const runId = ++this.runId;
        this.startElapsed();
        const result = await this.runner.run([{ command, args: [] }], input);
        if (runId !== this.runId)
            return; // Replaced by a newer run.
        this.stopElapsed();
        switch (result.status) {
            case 'done': {
                const digest = new TextDecoder().decode(result.stdout).match(/^[0-9a-f]+/)?.[0];
                if (result.exitCode === 0 && digest)
                    this.showResult(digest, '');
                else
                    this.showResult('', result.stderr.trim() || `${command} failed.`, true);
                break;
            }
            case 'cancelled':
                this.showResult('', 'Cancelled.');
                break;
            case 'error':
                this.showResult('', result.message, true);
                break;
            case 'timeout':
                break; // There's no time limit.
        }
    }
    startElapsed() {
        const started = Date.now();
        this.showResult('', 'Calculating…');
        this.cancelButton.hidden = false;
        window.clearInterval(this.elapsedTimer);
        this.elapsedTimer = window.setInterval(() => {
            this.status.textContent = `Calculating… ${Math.round((Date.now() - started) / 1000)} s`;
        }, 1000);
    }
    stopElapsed() {
        window.clearInterval(this.elapsedTimer);
        this.cancelButton.hidden = true;
    }
    showResult(digest, message, isError = false) {
        this.result = digest;
        this.hash.textContent = digest || '–';
        this.copyHashButton.disabled = !digest;
        this.status.textContent = message;
        this.status.hidden = !message;
        this.status.classList.toggle('error', isError);
        this.compare();
    }
    /** Switches to the algorithm a pasted checksum's length points to, then compares. */
    onExpectedInput() {
        const expected = normalizeChecksum(this.expected.value);
        const algorithm = Object.entries(ALGORITHMS).find(([, a]) => a.length === expected.length && /^[0-9a-f]+$/.test(expected));
        if (algorithm && algorithm[0] !== this.algorithm.value) {
            this.algorithm.value = algorithm[0];
            this.update();
            return;
        }
        this.compare();
    }
    compare() {
        const expected = normalizeChecksum(this.expected.value);
        this.match.classList.remove('match-ok', 'match-bad');
        if (!expected || !this.result) {
            this.match.hidden = true;
            return;
        }
        this.match.hidden = false;
        // Something that isn't a checksum at all says nothing about the file.
        const { name, length } = this.selected;
        if (expected.length !== length || !/^[0-9a-f]+$/.test(expected)) {
            this.match.textContent = `That doesn't look like a ${name} checksum, which is ${length} characters of 0–9 and a–f. Check what you pasted.`;
            return;
        }
        if (expected === this.result) {
            this.match.textContent = `✓ Match. The ${this.selected.name} checksums are identical.`;
            this.match.classList.add('match-ok');
        }
        else {
            this.match.textContent = `✗ No match. The ${this.selected.name} checksums are different.`;
            this.match.classList.add('match-bad');
        }
    }
    async copy(text, button) {
        const label = button.textContent;
        try {
            await navigator.clipboard.writeText(text);
            button.textContent = 'Copied';
        }
        catch {
            button.textContent = 'Copy failed';
        }
        window.setTimeout(() => (button.textContent = label), 1500);
    }
}
/** Accepts "HASH", "HASH  filename" or "sha256:HASH", in any case. */
function normalizeChecksum(value) {
    const first = value.trim().split(/\s+/)[0] ?? '';
    return first.replace(/^[a-z0-9-]+:/i, '').replace(/^\*/, '').toLowerCase();
}
function formatSize(bytes) {
    const units = ['bytes', 'KB', 'MB', 'GB', 'TB'];
    let size = bytes;
    let unit = 0;
    while (size >= 1024 && unit < units.length - 1) {
        size /= 1024;
        unit++;
    }
    return unit === 0 ? `${bytes} bytes` : `${size.toFixed(1)} ${units[unit]}`;
}
new ChecksumPage();
//# sourceMappingURL=main.js.map