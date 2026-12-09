import { ConverterClient } from './converter-client.js';
import { ResultItem } from './result-item.js';
const EXTENSIONS = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
};
const $ = (selector) => document.querySelector(selector);
const dropZone = $('#drop-zone');
const fileInput = $('#file-input');
const formatSelect = $('#format');
const qualityRow = $('#quality-row');
const qualityInput = $('#quality');
const qualityValue = $('#quality-value');
const results = $('#results');
const clearButton = $('#clear');
const client = new ConverterClient();
const items = [];
function outputName(name, format) {
    const base = name.replace(/\.[^.]+$/, '') || 'image';
    return `${base}.${EXTENSIONS[format]}`;
}
async function handleFile(file) {
    const format = formatSelect.value;
    const quality = Number(qualityInput.value);
    const item = new ResultItem(file.name);
    items.push(item);
    results.prepend(item.element);
    clearButton.hidden = false;
    try {
        const res = await client.convert(await file.arrayBuffer(), format, quality);
        if (res.ok)
            item.showResult(res.blob, outputName(file.name, format), res.width, res.height);
        else
            item.showError(res.error);
    }
    catch (err) {
        item.showError(err instanceof Error ? err.message : String(err));
    }
}
function handleFiles(files) {
    if (!files)
        return;
    // Not awaited: every file gets a row immediately. handleFile reports its own errors.
    for (const file of Array.from(files))
        handleFile(file);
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
formatSelect.addEventListener('change', updateQualityVisibility);
qualityInput.addEventListener('input', () => {
    qualityValue.value = `${Math.round(Number(qualityInput.value) * 100)}%`;
});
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
clearButton.addEventListener('click', () => {
    for (const item of items.splice(0))
        item.dispose();
    clearButton.hidden = true;
});
updateQualityVisibility();
//# sourceMappingURL=main.js.map