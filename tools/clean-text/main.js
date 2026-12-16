import { ToolPage } from '../../toybox/tool-page.js';
import { sedToolCommand } from '../sed/sed-command.js';
import { cleanTextCommand } from './clean-text-script.js';
const $ = (selector) => document.querySelector(selector);
const radios = (name) => Array.from(document.querySelectorAll(`input[name="${name}"]`));
const checkedValue = (inputs) => inputs.find((input) => input.checked)?.value ?? '';
const lineBreaks = radios('line-breaks');
const joinWith = radios('join-with');
const emptyLines = radios('empty-lines');
const joinWithGroup = $('#join-with');
const emptyLinesGroup = $('#empty-lines');
const optionsNote = $('#options-note');
const trim = $('#trim');
const collapse = $('#collapse');
const SAMPLE_INPUT = `   This text was copied from a PDF, so every
line   ends with a  break, and there are
extra   spaces.


A second paragraph, also
broken across lines.
`;
/** Disables options that don't apply to the chosen line-break handling. */
function updateForm() {
    const breaks = checkedValue(lineBreaks);
    joinWithGroup.disabled = breaks === 'keep';
    emptyLinesGroup.disabled = breaks !== 'keep';
    optionsNote.textContent =
        breaks === 'join' ? 'Empty lines are removed when joining everything into one line.'
            : breaks === 'paragraphs' ? 'Empty lines mark where paragraphs end, and are reduced to one between paragraphs.'
                : '';
    optionsNote.hidden = !optionsNote.textContent;
}
const page = new ToolPage(() => sedToolCommand(cleanTextCommand({
    trim: trim.checked,
    collapseSpaces: collapse.checked,
    emptyLines: checkedValue(emptyLines),
    lineBreaks: checkedValue(lineBreaks),
    joinWithSpace: checkedValue(joinWith) === 'space',
})), { program: 'sed', sampleInput: SAMPLE_INPUT, downloadSuffix: '-edited' });
page.watch(trim, collapse, ...lineBreaks, ...joinWith, ...emptyLines);
for (const input of lineBreaks)
    input.addEventListener('change', updateForm);
updateForm();
//# sourceMappingURL=main.js.map