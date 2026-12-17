import { describeCrash, describeFailure, describeWarnings } from '../../imagemagick/magick-messages.js';
import { MagickRunner } from '../../imagemagick/magick-runner.js';
import { convertCommand, outputFormat, outputName } from './convert-command.js';
import { ResultItem } from './result-item.js';
const $ = (selector) => document.querySelector(selector);
const MIME_TYPES = {
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    gif: 'image/gif',
};
/** Advice for an image that barely got smaller in its own format. */
function smallSavingHint(format, options) {
    if (format === 'png' && !options.reduceColors) {
        return 'PNG is lossless, so it rarely gets much smaller. Try "Reduce PNGs to 256 colours", or convert to WebP.';
    }
    if (format === 'gif')
        return 'GIFs are already limited to 256 colours. Converting to WebP usually makes them much smaller.';
    return 'This image may already be well compressed. Try a lower quality, or keep the original.';
}
function isHeic(file) {
    return /^image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name);
}
/**
 * Converts and compresses images with ImageMagick, one at a time. Changing an
 * option converts every file in the list again.
 *
 * Shared by the Image Converter, WebP Converter and Compress Images pages,
 * which differ only in their markup: #format is a select of output formats,
 * or a hidden input fixing the mode ("keep" or "webp-swap"), and its
 * data-sample attribute names the file shown in the command line until one
 * is added. #webp-to is only on the WebP page.
 */
class ImageConverterPage {
    runner = new MagickRunner();
    format = $('#format');
    webpTo = document.querySelector('#webp-to');
    sampleFile;
    qualityRow = $('#quality-row');
    quality = $('#quality');
    qualityValue = $('#quality-value');
    removeMetadata = $('#remove-metadata');
    reduceColorsRow = $('#reduce-colors-row');
    reduceColors = $('#reduce-colors');
    dropZone = $('#drop-zone');
    fileInput = $('#file-input');
    results = $('#results');
    clearButton = $('#clear');
    command = $('#command');
    copyCommandButton = $('#copy-command');
    items = [];
    /** Items waiting to be converted, in order. */
    queue = [];
    processing = false;
    constructor() {
        const sampleName = this.format.dataset.sample ?? 'photo.jpg';
        const sampleType = sampleName.endsWith('.webp') ? 'image/webp' : sampleName.endsWith('.png') ? 'image/png' : 'image/jpeg';
        this.sampleFile = new File([], sampleName, { type: sampleType });
        this.format.addEventListener('change', () => this.optionsChanged());
        this.webpTo?.addEventListener('change', () => this.optionsChanged());
        // Show the value while dragging; convert again once it's released.
        this.quality.addEventListener('input', () => {
            this.qualityValue.value = this.quality.value;
            this.updateCommand();
        });
        this.quality.addEventListener('change', () => this.optionsChanged());
        this.removeMetadata.addEventListener('change', () => this.optionsChanged());
        this.reduceColors.addEventListener('change', () => this.optionsChanged());
        this.fileInput.addEventListener('change', () => {
            this.addFiles(this.fileInput.files);
            this.fileInput.value = '';
        });
        this.dropZone.addEventListener('dragover', (event) => {
            event.preventDefault();
            this.dropZone.classList.add('dragging');
        });
        this.dropZone.addEventListener('dragleave', () => this.dropZone.classList.remove('dragging'));
        this.dropZone.addEventListener('drop', (event) => {
            event.preventDefault();
            this.dropZone.classList.remove('dragging');
            this.addFiles(event.dataTransfer?.files ?? null);
        });
        this.clearButton.addEventListener('click', () => this.clear());
        this.copyCommandButton.addEventListener('click', () => this.copyCommand());
        this.updateVisibility();
        this.updateCommand();
    }
    get options() {
        return {
            format: this.format.value,
            webpTo: (this.webpTo?.value ?? 'jpeg'),
            quality: Number(this.quality.value),
            removeMetadata: this.removeMetadata.checked,
            reduceColors: this.reduceColors.checked,
        };
    }
    addFiles(files) {
        if (!files?.length)
            return;
        const added = Array.from(files, (file) => new ResultItem(file));
        this.items.push(...added);
        this.results.append(...added.map((item) => item.element));
        this.clearButton.hidden = false;
        this.queue.push(...added);
        this.updateCommand();
        // Not awaited: rows show progress as they go, and convert() reports its own errors.
        this.processQueue();
    }
    /** Converts everything again with the new options. */
    optionsChanged() {
        this.updateVisibility();
        this.updateCommand();
        if (this.items.length === 0)
            return;
        for (const item of this.items)
            item.reset();
        this.queue = [...this.items];
        // The loop in processQueue carries on with the new queue.
        this.runner.cancel();
        this.processQueue();
    }
    clear() {
        this.queue = [];
        this.runner.cancel();
        for (const item of this.items)
            item.dispose();
        this.items = [];
        this.clearButton.hidden = true;
        this.updateCommand();
    }
    async processQueue() {
        if (this.processing)
            return;
        this.processing = true;
        let item;
        while ((item = this.queue.shift()))
            await this.convert(item);
        this.processing = false;
    }
    async convert(item) {
        if (isHeic(item.file)) {
            item.showError("HEIC photos aren't supported here.", { href: '/tools/heic/', text: 'Use the HEIC Converter.' });
            return;
        }
        const options = this.options;
        const format = outputFormat(item.file, options);
        const { job } = convertCommand(item.file, options);
        const result = await this.runner.run(job);
        // Cancelled because the options changed (the item is queued again) or
        // the list was cleared.
        if (result.status === 'cancelled')
            return;
        if (result.status === 'error') {
            item.showError(describeCrash(result.message));
        }
        else if (result.exitCode !== 0 || !result.output) {
            item.showError(describeFailure(result.stderr));
        }
        else {
            const sameFormat = item.file.type === MIME_TYPES[format];
            item.showResult(result.output, MIME_TYPES[format], outputName(item.file, format), sameFormat ? smallSavingHint(format, options) : null, describeWarnings(result.stderr));
        }
    }
    /**
     * Quality applies to JPEG and WebP, colour reduction to PNG. With "keep",
     * any format may be written; with "webp-swap", WebP and whatever WebP
     * images are converted to.
     */
    updateVisibility() {
        const { format, webpTo } = this.options;
        const possible = format === 'keep' ? ['jpeg', 'png', 'webp', 'gif'] : format === 'webp-swap' ? ['webp', webpTo] : [format];
        this.qualityRow.hidden = !possible.includes('jpeg') && !possible.includes('webp');
        this.reduceColorsRow.hidden = !possible.includes('png');
    }
    /** Shows the command for the first file in the list, or a sample file. */
    updateCommand() {
        this.command.textContent = convertCommand(this.items[0]?.file ?? this.sampleFile, this.options).command;
    }
    async copyCommand() {
        const button = this.copyCommandButton;
        const label = button.textContent;
        try {
            await navigator.clipboard.writeText(this.command.textContent ?? '');
            button.textContent = 'Copied';
        }
        catch {
            button.textContent = 'Copy failed';
        }
        window.setTimeout(() => (button.textContent = label), 1500);
    }
}
new ImageConverterPage();
//# sourceMappingURL=main.js.map