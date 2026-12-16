import { ToolPage } from '../../toybox/tool-page.js';
import { cutCommand } from './cut-command.js';
const $ = (selector) => document.querySelector(selector);
const separator = $('#separator');
const list = $('#list');
const listLabel = $('#list-label');
const listHint = $('#list-hint');
const keepOrder = $('#keep-order');
const outputSeparator = $('#output-separator');
const outputSeparatorField = $('#output-separator-field');
const SAMPLE_INPUT = 'name,email,team,score\nAda,ada@example.com,Engineering,92\nGrace,grace@example.com,Research,87\nAlan,alan@example.com,Research,95\n';
function updateForm() {
    const characters = separator.value === 'characters';
    listLabel.textContent = characters ? 'Characters to keep' : 'Columns to keep';
    listHint.textContent = characters
        ? 'Positions and ranges separated by commas: 1-10 keeps the first 10 characters, 5- keeps from the 5th to the end.'
        : 'Column numbers and ranges separated by commas: 1,3 or 2-4, or 3- for column 3 to the end.';
    outputSeparatorField.hidden = characters;
}
const page = new ToolPage(() => cutCommand({
    separator: separator.value,
    list: list.value,
    keepOrder: keepOrder.checked,
    outputSeparator: outputSeparator.value,
}), { program: 'cut', sampleInput: SAMPLE_INPUT, downloadSuffix: '-columns' });
page.watch(separator, list, keepOrder, outputSeparator);
separator.addEventListener('change', updateForm);
updateForm();
for (const button of Array.from(document.querySelectorAll('[data-example]'))) {
    button.addEventListener('click', () => {
        const data = button.dataset;
        separator.value = data.separator ?? ',';
        list.value = data.list ?? '1';
        keepOrder.checked = 'keepOrder' in data;
        outputSeparator.value = data.output ?? 'same';
        updateForm();
        page.setInput(data.input ?? '');
    });
}
//# sourceMappingURL=main.js.map