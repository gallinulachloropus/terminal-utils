export function formatBytes(bytes) {
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
/** "62% smaller" or "8% larger", compared with the original. */
function sizeChange(before, after) {
    const percent = Math.round((1 - after / before) * 100);
    if (percent > 0)
        return `${percent}% smaller`;
    if (percent < 0)
        return `${-percent}% larger`;
    return 'same size';
}
/**
 * One row in the results list: progress, then a preview, the new size and a
 * download link, or an error. A row can be reset and filled again when the
 * options change.
 */
export class ResultItem {
    file;
    element = document.createElement('li');
    preview = document.createElement('a');
    status = document.createElement('span');
    note = document.createElement('p');
    download = document.createElement('a');
    objectUrl = null;
    /** The converted file, for "Download all". */
    output = null;
    /** The original's dimensions, when the browser can read them. */
    originalSize = null;
    constructor(file) {
        this.file = file;
        this.element.className = 'result image-result';
        this.preview.className = 'result-preview';
        this.preview.target = '_blank';
        this.preview.hidden = true;
        const text = document.createElement('div');
        text.className = 'result-text';
        const name = document.createElement('span');
        name.className = 'result-name';
        name.textContent = file.name;
        this.status.className = 'result-status';
        this.note.className = 'result-note';
        this.note.hidden = true;
        text.append(name, this.status, this.note);
        this.download.className = 'button';
        this.download.hidden = true;
        this.element.append(this.preview, text, this.download);
        this.reset();
    }
    /** Back to "Waiting…" in the queue, freeing the previous result. */
    reset() {
        this.revoke();
        this.element.classList.remove('error');
        this.status.textContent = 'Waiting…';
        this.note.hidden = true;
        this.preview.hidden = true;
        this.preview.replaceChildren();
        this.download.hidden = true;
    }
    /** note: e.g. a warning that a very large image will be slow. */
    converting(note) {
        this.status.textContent = 'Converting…';
        this.note.textContent = note ?? '';
        this.note.hidden = !note;
    }
    /**
     * smallSavingHint: shown when the result is less than 5% smaller than the
     * original (null when the format changed, since then sizes aren't comparable).
     */
    showResult(data, type, downloadName, smallSavingHint, warning) {
        this.revoke();
        const blob = new Blob([data], { type });
        this.objectUrl = URL.createObjectURL(blob);
        this.output = { name: downloadName, blob };
        // Same format but bigger: the original is the better file to keep.
        const larger = smallSavingHint !== null && blob.size >= this.file.size;
        const image = document.createElement('img');
        image.alt = '';
        image.decoding = 'async';
        image.src = this.objectUrl;
        const details = `${formatBytes(this.file.size)} → ${formatBytes(blob.size)} (${sizeChange(this.file.size, blob.size)})`;
        this.status.textContent = details;
        // The dimensions come from the browser once the preview has loaded.
        // "4032×3024 → 1280×960" when the size changed.
        image.addEventListener('load', () => {
            const after = `${image.naturalWidth}×${image.naturalHeight}`;
            const before = this.originalSize && `${this.originalSize.width}×${this.originalSize.height}`;
            this.status.textContent = `${before && before !== after ? `${before} → ` : ''}${after} · ${details}`;
        });
        this.preview.href = this.objectUrl;
        this.preview.title = `Open ${downloadName} in a new tab`;
        this.preview.append(image);
        this.preview.hidden = false;
        this.note.hidden = true;
        if (warning) {
            this.note.textContent = warning;
            this.note.hidden = false;
        }
        else if (larger) {
            this.note.textContent = `Larger than the original, so keep your original. ${smallSavingHint}`;
            this.note.hidden = false;
        }
        else if (smallSavingHint && blob.size > this.file.size * 0.95) {
            this.note.textContent = smallSavingHint;
            this.note.hidden = false;
        }
        this.download.className = larger ? 'button secondary' : 'button';
        this.download.href = this.objectUrl;
        this.download.download = downloadName;
        this.download.textContent = 'Download';
        // Give each link a unique accessible name: "Download photo.webp".
        const hidden = document.createElement('span');
        hidden.className = 'visually-hidden';
        hidden.textContent = ` ${downloadName}`;
        this.download.append(hidden);
        this.download.hidden = false;
    }
    /** link: an optional pointer to another tool, added after the message. */
    showError(message, link) {
        this.revoke();
        this.element.classList.add('error');
        this.note.hidden = true;
        this.status.textContent = message;
        if (link) {
            const anchor = document.createElement('a');
            anchor.href = link.href;
            anchor.textContent = link.text;
            this.status.append(' ', anchor);
        }
    }
    /** Removes the row and frees the converted image's memory. */
    dispose() {
        this.revoke();
        this.element.remove();
    }
    revoke() {
        if (this.objectUrl)
            URL.revokeObjectURL(this.objectUrl);
        this.objectUrl = null;
        this.output = null;
    }
}
//# sourceMappingURL=result-item.js.map