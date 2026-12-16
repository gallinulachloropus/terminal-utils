import { ToolPage } from '../../toybox/tool-page.js';
import { sedToolCommand } from '../sed/sed-command.js';
import { findReplaceCommand } from './find-replace-script.js';
const $ = (selector) => document.querySelector(selector);
const modeInputs = Array.from(document.querySelectorAll('input[name="mode"]'));
const findInput = $('#find');
const replaceInput = $('#replace');
const placeholderHelp = $('#placeholder-help');
const regexHelp = $('#regex-help');
const matchCase = $('#match-case');
const wholeWords = $('#whole-words');
const lineFilter = $('#line-filter');
const lineFilterField = $('#line-filter-field');
const lineFilterText = $('#line-filter-text');
const SAMPLE_INPUT = 'What colour is it?\nThe colours are bright and colourful.\n';
function selectedMode() {
    return (modeInputs.find((input) => input.checked)?.value ?? 'plain');
}
/** Shows the help and fields that apply to the current choices. */
function updateForm() {
    const mode = selectedMode();
    placeholderHelp.hidden = mode !== 'placeholders';
    regexHelp.hidden = mode !== 'regex';
    wholeWords.disabled = mode === 'regex';
    lineFilterField.hidden = lineFilter.value === 'all';
}
const page = new ToolPage(() => sedToolCommand(findReplaceCommand({
    mode: selectedMode(),
    find: findInput.value,
    replace: replaceInput.value,
    matchCase: matchCase.checked,
    wholeWords: wholeWords.checked,
    lineFilter: lineFilter.value,
    lineFilterText: lineFilterText.value,
})), { program: 'sed', sampleInput: SAMPLE_INPUT, downloadSuffix: '-edited' });
page.watch(findInput, replaceInput, matchCase, wholeWords, lineFilter, lineFilterText, ...modeInputs);
for (const element of [lineFilter, ...modeInputs])
    element.addEventListener('change', updateForm);
updateForm();
for (const button of Array.from(document.querySelectorAll('[data-example]'))) {
    button.addEventListener('click', () => {
        const data = button.dataset;
        for (const input of modeInputs)
            input.checked = input.value === data.mode;
        findInput.value = data.find ?? '';
        replaceInput.value = data.replace ?? '';
        matchCase.checked = 'matchCase' in data;
        wholeWords.checked = 'wholeWords' in data;
        lineFilter.value = data.filter ?? 'all';
        lineFilterText.value = data.filterText ?? '';
        updateForm();
        page.setInput(data.input ?? '');
        findInput.focus();
    });
}
//# sourceMappingURL=main.js.map