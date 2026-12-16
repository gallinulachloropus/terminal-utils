// The Word Counter's wc command, and parsing of its output.
/** Lines, words, characters, bytes and the longest line, in wc's output order. */
export const WC_STAGE = { command: 'wc', args: ['-l', '-w', '-m', '-c', '-L'] };
/** Parses wc's "lines words chars bytes longest path" output. */
export function parseWc(stdout, input) {
    const numbers = stdout.trim().split(/\s+/).slice(0, 5).map(Number);
    if (numbers.length < 5 || numbers.some((n) => !Number.isInteger(n)))
        return null;
    const [lineBreaks, words, characters, bytes, longestLine] = numbers;
    const unterminated = input !== '' && !input.endsWith('\n');
    return { lines: lineBreaks + (unterminated ? 1 : 0), lineBreaks, words, characters, bytes, longestLine };
}
/** Reading time at about 240 words a minute, e.g. "3 min" or "< 1 min".
 * Non-breaking spaces keep it on one line in its stat box. */
export function readingTime(words) {
    const minutes = Math.round(words / 240);
    return words === 0 ? '0\u00a0min' : minutes < 1 ? '<\u00a01\u00a0min' : `${minutes}\u00a0min`;
}
//# sourceMappingURL=wc-stats.js.map