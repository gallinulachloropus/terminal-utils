import { zipFiles } from '../../zip.js';
import { ConverterClient } from './converter-client.js';
import { ResultItem } from './result-item.js';
const EXTENSIONS = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
};
/** ftyp brands of HEIF files: iPhone HEIC photos, image sequences and generic HEIF. */
const HEIF_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'hevm', 'hevs', 'mif1', 'msf1', 'mif2', 'miaf']);
const $ = (selector) => document.querySelector(selector);
const dropZone = $('#drop-zone');
const fileInput = $('#file-input');
const formatSelect = $('#format');
const qualityRow = $('#quality-row');
const qualityInput = $('#quality');
const qualityValue = $('#quality-value');
const results = $('#results');
const resultsStatus = $('#results-status');
const downloadAllButton = $('#download-all');
const clearButton = $('#clear');
const client = new ConverterClient();
let items = [];
/** Conversions in progress, for "Download all" and the screen reader summary. */
let pending = 0;
function outputName(name, format) {
    const base = name.replace(/\.[^.]+$/, '') || 'image';
    return `${base}.${EXTENSIONS[format]}`;
}
/** Reads the file's ftyp box, which says what kind of ISO media file it is. */
async function fileKind(file) {
    const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const box = String.fromCharCode(...head.subarray(4, 12));
    if (!box.startsWith('ftyp'))
        return 'other';
    const brand = box.slice(4);
    if (brand === 'avif' || brand === 'avis')
        return 'avif';
    return HEIF_BRANDS.has(brand) ? 'heif' : 'other';
}
async function convert(item) {
    const generation = ++item.generation;
    const format = formatSelect.value;
    const quality = Number(qualityInput.value) / 100;
    item.reset();
    pending++;
    updateDownloadAll();
    try {
        const kind = await fileKind(item.file);
        if (generation !== item.generation)
            return;
        if (kind === 'avif') {
            item.showError("AVIF images aren't supported.");
            return;
        }
        if (kind === 'other') {
            item.showError("This isn't a HEIC or HEIF file.", { href: '/tools/image-converter/', text: 'Use the Image Converter for other images.' });
            return;
        }
        const res = await client.convert(await item.file.arrayBuffer(), format, quality);
        // Converted again with new options meanwhile; that result will show instead.
        if (generation !== item.generation)
            return;
        if (res.ok)
            item.showResult(res.blob, outputName(item.file.name, format), res.width, res.height);
        else
            item.showError(res.error);
    }
    catch (err) {
        if (generation === item.generation)
            item.showError(err instanceof Error ? err.message : String(err));
    }
    finally {
        pending--;
        updateDownloadAll();
        if (pending === 0)
            announce();
    }
}
function handleFiles(files) {
    if (!files?.length)
        return;
    const added = Array.from(files, (file) => new ResultItem(file));
    items.push(...added);
    results.append(...added.map((item) => item.element));
    clearButton.hidden = false;
    // Not awaited: every file gets a row immediately. convert() reports its own errors.
    for (const item of added)
        convert(item);
}
/** Converts every file again with the new options. */
function optionsChanged() {
    for (const item of items)
        convert(item);
}
/** Offered once everything is converted and there's more than one file. */
function updateDownloadAll() {
    downloadAllButton.hidden = pending > 0 || items.filter((item) => item.output).length < 2;
}
async function downloadAll() {
    const outputs = items.flatMap((item) => (item.output ? [item.output] : []));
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
function announce() {
    if (!items.length)
        return;
    const converted = items.filter((item) => item.output).length;
    const failed = items.length - converted;
    const photos = (n) => `${n} photo${n === 1 ? '' : 's'}`;
    resultsStatus.textContent = failed
        ? `Converted ${converted} of ${photos(items.length)}. ${failed} could not be converted.`
        : `Converted ${photos(converted)}.`;
}
function supportsEncoding(type) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    return canvas.toDataURL(type).startsWith(`data:${type}`);
}
function updateQualityVisibility() {
    qualityRow.hidden = formatSelect.value === 'image/png';
}
for (const option of Array.from(formatSelect.options)) {
    if (!supportsEncoding(option.value)) {
        option.disabled = true;
        option.textContent += ' (not supported in this browser)';
    }
}
formatSelect.addEventListener('change', () => {
    updateQualityVisibility();
    optionsChanged();
});
// Show the value while dragging; convert again once it's released.
qualityInput.addEventListener('input', () => (qualityValue.value = qualityInput.value));
qualityInput.addEventListener('change', optionsChanged);
fileInput.addEventListener('change', () => {
    handleFiles(fileInput.files);
    fileInput.value = '';
});
dropZone.addEventListener('dragover', (event) => {
    event.preventDefault();
    dropZone.classList.add('dragging');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragging'));
dropZone.addEventListener('drop', (event) => {
    event.preventDefault();
    dropZone.classList.remove('dragging');
    handleFiles(event.dataTransfer?.files ?? null);
});
downloadAllButton.addEventListener('click', () => downloadAll());
clearButton.addEventListener('click', () => {
    for (const item of items)
        item.dispose();
    items = [];
    clearButton.hidden = true;
    updateDownloadAll();
});
updateQualityVisibility();
//# sourceMappingURL=main.js.map