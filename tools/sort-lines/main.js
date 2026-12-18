import { ToolPage } from '../../toybox/tool-page.js';
import { sortCommand } from './sort-command.js';
const $ = (selector) => document.querySelector(selector);
const orderInputs = Array.from(document.querySelectorAll('input[name="order"]'));
const reverse = $('#reverse');
const ignoreCase = $('#ignore-case');
const unique = $('#unique');
const keepOrder = $('#keep-order');
const ignoreLeadingSpaces = $('#leading-spaces');
const sortBy = $('#sort-by');
const columnFields = $('#column-fields');
const column = $('#column');
const separator = $('#separator');
const optionsNote = $('#options-note');
const SAMPLE_INPUT = 'banana\nCherry\napple\ndate\nBanana\napple\nelderberry\n';
const selectedOrder = () => (orderInputs.find((input) => input.checked)?.value ?? 'alphabetical');
function updateForm() {
    keepOrder.disabled = !unique.checked;
    // Without sorting, only "Ignore case" still applies.
    const unsorted = unique.checked && keepOrder.checked;
    for (const input of [...orderInputs, reverse, ignoreLeadingSpaces, sortBy, column, separator])
        input.disabled = unsorted;
    ignoreCase.disabled = !unsorted && selectedOrder() !== 'alphabetical';
    columnFields.hidden = sortBy.value !== 'column';
    optionsNote.textContent = unsorted
        ? 'Lines stay in their original order, and only the first copy of each is kept.'
        : unique.checked && sortBy.value === 'column'
            ? 'Lines with the same value in the chosen column count as duplicates, so only the first is kept.'
            : '';
    optionsNote.hidden = !optionsNote.textContent;
}
const page = new ToolPage(() => sortCommand({
    order: selectedOrder(),
    reverse: reverse.checked,
    ignoreCase: ignoreCase.checked,
    unique: unique.checked,
    keepOrder: keepOrder.checked,
    ignoreLeadingSpaces: ignoreLeadingSpaces.checked,
    column: sortBy.value === 'column' ? column.valueAsNumber : null,
    separator: separator.value,
}), { program: 'sort', sampleInput: SAMPLE_INPUT, downloadSuffix: '-sorted' });
page.watch(reverse, ignoreCase, unique, keepOrder, ignoreLeadingSpaces, sortBy, column, separator, ...orderInputs);
for (const element of [unique, keepOrder, sortBy, ...orderInputs])
    element.addEventListener('change', updateForm);
updateForm();
for (const button of Array.from(document.querySelectorAll('[data-example]'))) {
    button.addEventListener('click', () => {
        const data = button.dataset;
        for (const input of orderInputs)
            input.checked = input.value === (data.order ?? 'alphabetical');
        reverse.checked = 'reverse' in data;
        ignoreCase.checked = 'ignoreCase' in data;
        unique.checked = 'unique' in data;
        keepOrder.checked = 'keepOrder' in data;
        ignoreLeadingSpaces.checked = false;
        sortBy.value = data.column ? 'column' : 'line';
        column.value = data.column ?? '1';
        separator.value = data.separator ?? 'whitespace';
        updateForm();
        page.setInput(data.input ?? '');
    });
}
//# sourceMappingURL=main.js.map