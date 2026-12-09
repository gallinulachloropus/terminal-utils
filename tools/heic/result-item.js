function formatBytes(bytes) {
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
/** One row in the results list: shows progress, then a download link or an error. */
export class ResultItem {
    element = document.createElement('li');
    status = document.createElement('span');
    objectUrl = null;
    disposed = false;
    constructor(fileName) {
        const name = document.createElement('span');
        name.className = 'result-name';
        name.textContent = fileName;
        this.status.className = 'result-status';
        this.status.textContent = 'Converting…';
        this.element.className = 'result';
        this.element.append(name, this.status);
    }
    showResult(blob, downloadName, width, height) {
        if (this.disposed)
            return; // Cleared while converting; don't create a URL nobody will free.
        this.objectUrl = URL.createObjectURL(blob);
        this.status.textContent = `${width}×${height} · ${formatBytes(blob.size)}`;
        const link = document.createElement('a');
        link.className = 'button';
        link.href = this.objectUrl;
        link.download = downloadName;
        link.textContent = 'Download';
        // Give each link a unique accessible name: "Download photo.jpg".
        const hidden = document.createElement('span');
        hidden.className = 'visually-hidden';
        hidden.textContent = ` ${downloadName}`;
        link.append(hidden);
        this.element.append(link);
    }
    showError(message) {
        this.element.classList.add('error');
        this.status.textContent = message;
    }
    /** Removes the row and frees the converted image's memory. */
    dispose() {
        this.disposed = true;
        if (this.objectUrl)
            URL.revokeObjectURL(this.objectUrl);
        this.objectUrl = null;
        this.element.remove();
    }
}
//# sourceMappingURL=result-item.js.map