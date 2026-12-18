const $ = (selector) => document.querySelector(selector);
/**
 * The Image Resizer's size options, like an image editor's: width and height
 * with a "lock aspect ratio" button, or a percentage, plus presets. Only on
 * the Image Resizer page.
 *
 * Locked, the field typed in last sets the size and the other is filled in
 * from the first image's proportions. Every image keeps its own proportions,
 * since a list can mix shapes. Unlocked, both are used, and the fit choice
 * says what to do when an image's shape differs.
 */
export class ResizeControls {
    by = $('#resize-by');
    dimensions = $('#resize-dimensions');
    width = $('#resize-width');
    height = $('#resize-height');
    lock = $('#lock-ratio');
    percent = $('#resize-percent');
    percentField = $('#resize-percent-field');
    fitGroup = $('#resize-fit');
    fitInputs = Array.from(document.querySelectorAll('input[name="fit"]'));
    noEnlargeRow = $('#no-enlarge-row');
    noEnlarge = $('#no-enlarge');
    /** With the ratio locked, the side that sets the size. */
    driver = 'width';
    /** The first image's width ÷ height, for filling in the other side. */
    ratio = null;
    /** The controls, or null on pages without them. */
    static find() {
        return document.querySelector('#resize-by') ? new ResizeControls() : null;
    }
    get locked() {
        return this.lock.getAttribute('aria-pressed') === 'true';
    }
    /**
     * changed: the options are final (a select or checkbox changed, or a number
     * was committed), so convert again. typing: a number is being edited.
     */
    listen(changed, typing) {
        for (const [input, side] of [[this.width, 'width'], [this.height, 'height']]) {
            input.addEventListener('input', () => {
                if (this.locked) {
                    this.driver = side;
                    this.fillOtherSide();
                }
                typing();
            });
            input.addEventListener('change', changed);
        }
        this.percent.addEventListener('input', typing);
        this.percent.addEventListener('change', changed);
        this.lock.addEventListener('click', () => {
            this.setLocked(!this.locked);
            changed();
        });
        for (const input of [this.by, this.noEnlarge, ...this.fitInputs])
            input.addEventListener('change', changed);
        for (const button of Array.from(document.querySelectorAll('[data-preset]'))) {
            button.addEventListener('click', () => {
                const { width, height, percent, fit } = button.dataset;
                if (percent) {
                    this.by.value = 'percent';
                    this.percent.value = percent;
                }
                else {
                    this.by.value = 'dimensions';
                    // A preset with both sides is an exact size; with one, it sets that side.
                    this.setLocked(!(width && height));
                    this.width.value = width ?? '';
                    this.height.value = height ?? '';
                    this.driver = width ? 'width' : 'height';
                    if (fit)
                        for (const input of this.fitInputs)
                            input.checked = input.value === fit;
                    this.fillOtherSide();
                }
                changed();
            });
        }
    }
    /** The first image's size, used to fill in the locked side (null when the list is empty). */
    setReference(size) {
        this.ratio = size && size.height ? size.width / size.height : null;
        this.fillOtherSide();
    }
    get options() {
        const base = {
            percent: this.percent.valueAsNumber,
            width: this.width.valueAsNumber,
            height: this.height.valueAsNumber,
            noEnlarge: this.noEnlarge.checked,
        };
        if (this.by.value === 'percent')
            return { ...base, by: 'percent', fit: 'fit' };
        if (this.locked)
            return { ...base, by: this.driver, fit: 'fit' };
        const fit = (this.fitInputs.find((input) => input.checked)?.value ?? 'fill');
        return { ...base, by: 'box', fit };
    }
    /** Shows the fields the current choice uses. */
    updateVisibility() {
        const { by, fit } = this.options;
        this.dimensions.hidden = by === 'percent';
        this.percentField.hidden = by !== 'percent';
        this.fitGroup.hidden = by !== 'box';
        // Filling or stretching always reaches the exact size, and a percentage
        // says exactly how big.
        this.noEnlargeRow.hidden = by === 'percent' || (by === 'box' && fit !== 'fit');
    }
    setLocked(locked) {
        this.lock.setAttribute('aria-pressed', String(locked));
        this.lock.title = locked ? 'Aspect ratio locked: click to set width and height separately' : 'Lock aspect ratio';
        if (locked)
            this.fillOtherSide();
    }
    /** With the ratio locked, sets the other side from the driving one. Empty until there's an image to measure. */
    fillOtherSide() {
        if (!this.locked)
            return;
        const [from, to] = this.driver === 'width' ? [this.width, this.height] : [this.height, this.width];
        const value = from.valueAsNumber;
        if (!this.ratio || !Number.isFinite(value) || value < 1) {
            to.value = '';
            return;
        }
        to.value = String(Math.max(1, Math.round(this.driver === 'width' ? value / this.ratio : value * this.ratio)));
    }
}
//# sourceMappingURL=resize-controls.js.map