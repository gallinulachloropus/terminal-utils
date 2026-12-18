import { describeCrash, describeFailure, describeWarnings } from '../../imagemagick/magick-messages.js';
import { MagickRunner } from '../../imagemagick/magick-runner.js';
import { convertCommand, outputFormat, outputName, resizeError } from './convert-command.js';
import { zipFiles } from '../../zip.js';
import { ResizeControls } from './resize-controls.js';
import { ResultItem } from './result-item.js';
const $ = (selector) => document.querySelector(selector);
/** Above this, warn that converting will be slow and memory hungry. */
const LARGE_MEGAPIXELS = 50;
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
    return 'This image may already be well compressed. Try a lower quality.';
}
/** Explains why "Don't enlarge smaller images" left an image at its size. */
function notEnlargedNote(size, options) {
    const resize = options.resize;
    if (!size || !resize?.noEnlarge)
        return null;
    const fits = resize.by === 'width' ? size.width <= resize.width
        : resize.by === 'height' ? size.height <= resize.height
            : resize.by === 'box' && resize.fit === 'fit' && size.width <= resize.width && size.height <= resize.height;
    return fits ? 'Already within this size, so it was left as it is. Untick "Don\'t enlarge smaller images" to enlarge it.' : null;
}
function isHeic(file) {
    return /^image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name);
}
/** The image's width and height, read by the browser (null for formats it can't open, such as PSD). */
function dimensions(file) {
    return new Promise((resolve) => {
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.onload = () => {
            URL.revokeObjectURL(url);
            resolve({ width: image.naturalWidth, height: image.naturalHeight });
        };
        image.onerror = () => {
            URL.revokeObjectURL(url);
            resolve(null);
        };
        image.src = url;
    });
}
/**
 * Converts and compresses images with ImageMagick, one at a time. Changing an
 * option converts every file in the list again.
 *
 * Shared by the Image Converter, WebP Converter, Compress Images and Image
 * Resizer pages, which differ only in their markup: #format is a select of
 * output formats, or a hidden input fixing the mode ("keep" or "webp-swap"),
 * and its data-sample attribute names the file shown in the command line
 * until one is added. #webp-to is only on the WebP page, and the resize
 * controls only on the resizer.
 */
class ImageConverterPage {
    runner = new MagickRunner();
    format = $('#format');
    webpTo = document.querySelector('#webp-to');
    resize = ResizeControls.find();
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
    downloadAllButton = $('#download-all');
    resultsStatus = $('#results-status');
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
        // A page can turn an option on by default (Compress Images: reduce colours).
        if (this.format.dataset.reduceColors !== undefined)
            this.reduceColors.checked = true;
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
        this.resize?.listen(() => this.optionsChanged(), () => this.updateCommand());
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
        this.downloadAllButton.addEventListener('click', () => this.downloadAll());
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
            resize: this.resize?.options,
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
        this.resize?.setReference(null);
        this.clearButton.hidden = true;
        this.updateDownloadAll();
        this.updateCommand();
    }
    async processQueue() {
        if (this.processing)
            return;
        this.processing = true;
        this.updateDownloadAll();
        let item;
        while ((item = this.queue.shift()))
            await this.convert(item);
        this.processing = false;
        this.updateDownloadAll();
        this.announce();
    }
    /** Offered once everything is converted and there's more than one file. */
    updateDownloadAll() {
        const done = this.items.filter((item) => item.output);
        this.downloadAllButton.hidden = this.processing || done.length < 2;
    }
    async downloadAll() {
        const outputs = this.items.flatMap((item) => (item.output ? [item.output] : []));
        if (!outputs.length)
            return;
        const url = URL.createObjectURL(await zipFiles(outputs.map(({ name, blob }) => ({ name, data: blob }))));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'images.zip';
        link.click();
        // Revoking immediately can cancel the download in some browsers.
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    /** One line for screen readers when the list is done, rather than every row. */
    announce() {
        if (!this.items.length)
            return;
        const converted = this.items.filter((item) => item.output).length;
        const failed = this.items.length - converted;
        const images = (n) => `${n} image${n === 1 ? '' : 's'}`;
        this.resultsStatus.textContent = failed
            ? `Converted ${converted} of ${images(this.items.length)}. ${failed} could not be converted.`
            : `Converted ${images(converted)}.`;
    }
    async convert(item) {
        if (isHeic(item.file)) {
            item.showError("HEIC photos aren't supported here.", { href: '/tools/heic/', text: 'Use the HEIC Converter.' });
            return;
        }
        const options = this.options;
        const invalid = options.resize && resizeError(options.resize);
        if (invalid) {
            item.showError(invalid);
            return;
        }
        item.originalSize ??= await dimensions(item.file);
        // The list may have been cleared, or the options changed, meanwhile.
        if (!this.items.includes(item) || this.queue.includes(item))
            return;
        // The first image's proportions fill in the locked side of the size.
        if (item === this.items[0])
            this.resize?.setReference(item.originalSize);
        const megapixels = item.originalSize ? (item.originalSize.width * item.originalSize.height) / 1e6 : 0;
        item.converting(megapixels > LARGE_MEGAPIXELS
            ? `This is a large image (${Math.round(megapixels)} megapixels), so it may take a while and use a lot of memory.`
            : null);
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
            // Sizes are only comparable when neither the format nor the dimensions changed.
            const comparable = item.file.type === MIME_TYPES[format] && !options.resize;
            item.showResult(result.output, MIME_TYPES[format], outputName(item.file, format, !!options.resize), comparable ? smallSavingHint(format, options) : null, describeWarnings(result.stderr) ?? notEnlargedNote(item.originalSize, options));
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
        this.resize?.updateVisibility();
    }
    /** Shows the command for the first file in the list, or a sample file. */
    updateCommand() {
        const options = this.options;
        const invalid = options.resize && resizeError(options.resize);
        this.command.textContent = invalid ? 'magick …' : convertCommand(this.items[0]?.file ?? this.sampleFile, options).command;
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