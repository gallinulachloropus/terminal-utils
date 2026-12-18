function formatBytes(bytes) {
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
/**
 * One row in the results list: shows progress, then a download link or an
 * error. A row can be reset and filled again when the options change.
 */
export class ResultItem {
    file;
    element = document.createElement('li');
    status = document.createElement('span');
    download = document.createElement('a');
    objectUrl = null;
    disposed = false;
    /** The converted file, for "Download all". */
    output = null;
    /** Increases with every conversion, so a replaced conversion's result is ignored. */
    generation = 0;
    constructor(file) {
        this.file = file;
        const name = document.createElement('span');
        name.className = 'result-name';
        name.textContent = file.name;
        this.status.className = 'result-status';
        this.download.className = 'button';
        this.download.hidden = true;
        this.element.className = 'result';
        this.element.append(name, this.status, this.download);
        this.reset();
    }
    /** Back to "Converting…", freeing the previous result. */
    reset() {
        this.revoke();
        this.element.classList.remove('error');
        this.status.textContent = 'Converting…';
        this.download.hidden = true;
    }
    showResult(blob, downloadName, width, height) {
        if (this.disposed)
            return; // Cleared while converting; don't create a URL nobody will free.
        this.revoke();
        this.objectUrl = URL.createObjectURL(blob);
        this.output = { name: downloadName, blob };
        this.status.textContent = `${width}×${height} · ${formatBytes(blob.size)}`;
        this.download.href = this.objectUrl;
        this.download.download = downloadName;
        this.download.textContent = 'Download';
        // Give each link a unique accessible name: "Download photo.jpg".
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
        this.disposed = true;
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