import { ToolPage } from '../../toybox/tool-page.js';
import { parseWc, readingTime, WC_STAGE } from './wc-stats.js';
const $ = (selector) => document.querySelector(selector);
const input = $('#input');
const stats = {
    words: $('#stat-words'),
    characters: $('#stat-characters'),
    lines: $('#stat-lines'),
    bytes: $('#stat-bytes'),
    longestLine: $('#stat-longest'),
    readingTime: $('#stat-reading'),
};
const linesNote = $('#lines-note');
const summary = $('#stats-summary');
// Screen readers hear a one-line summary once typing pauses, rather than
// every count after each keystroke.
const SUMMARY_DELAY_MS = 1500;
let summaryTimer = 0;
const SAMPLE_INPUT = 'Paste or type your text here to count its words, characters and lines.\n\nThe counts update as you type.\n';
function render(stdout) {
    const result = stdout === null ? null : parseWc(stdout, input.value);
    const format = (n) => (n === undefined ? '–' : n.toLocaleString());
    stats.words.textContent = format(result?.words);
    stats.characters.textContent = format(result?.characters);
    stats.lines.textContent = format(result?.lines);
    stats.bytes.textContent = format(result?.bytes);
    stats.longestLine.textContent = format(result?.longestLine);
    stats.readingTime.textContent = result ? readingTime(result.words) : '–';
    // wc counts line breaks, so it misses a last line that doesn't end in one.
    linesNote.hidden = !result || result.lines === result.lineBreaks;
    if (result)
        linesNote.textContent = `wc -l counts line breaks, so it reports ${format(result.lineBreaks)}: the last line doesn't end with one.`;
    window.clearTimeout(summaryTimer);
    summaryTimer = window.setTimeout(() => {
        summary.textContent = result ? `${format(result.words)} words, ${format(result.characters)} characters.` : '';
    }, SUMMARY_DELAY_MS);
}
new ToolPage(() => ({ stages: [WC_STAGE] }), {
    program: 'wc',
    sampleInput: SAMPLE_INPUT,
    downloadSuffix: '',
    renderOutput: render,
});
//# sourceMappingURL=main.js.map