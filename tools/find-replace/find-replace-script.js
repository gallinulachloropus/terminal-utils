// Turns the Find and Replace form into a sed command.
import { escapeRegex, escapeRegexIgnoringCase, escapeReplacement, notCharRun, pickDelimiter } from '../sed/sed-escape.js';
const PLACEHOLDER = /\{([A-Za-z_]\w*)\}/g;
const WORD_CHAR = /^[\p{L}\p{N}_]$/u;
const MAX_PLACEHOLDERS = 9; // sed back-references go from \1 to \9.
function literalPattern(find, replace) {
    return {
        regex: escapeRegex(find),
        replacement: escapeReplacement(replace),
        startsWithWord: WORD_CHAR.test(find[0]),
        endsWithWord: WORD_CHAR.test(find[find.length - 1]),
    };
}
/**
 * "{name}" in Find matches a single word when it starts or ends the pattern,
 * and everything up to the next character of the pattern when it's between
 * other text (so "Dear {name}," matches names with spaces). "{name}" in
 * Replace inserts what it matched.
 */
function placeholderPattern(find, replace) {
    const names = [];
    let regex = '';
    let last = 0;
    for (const match of find.matchAll(PLACEHOLDER)) {
        const name = match[1];
        const before = find.slice(last, match.index);
        if (names.length && before === '') {
            return { error: `Put some text between {${names[names.length - 1]}} and {${name}}, so it's clear where one ends and the next begins.` };
        }
        if (names.includes(name))
            return { error: `{${name}} is used twice in Find. Each placeholder can appear there only once.` };
        names.push(name);
        last = match.index + match[0].length;
        const next = find[last];
        const atEdge = match.index === 0 || next === undefined;
        regex += escapeRegex(before) + (atEdge ? '([[:alnum:]_]+)' : `(${notCharRun(next)})`);
    }
    regex += escapeRegex(find.slice(last));
    if (names.length > MAX_PLACEHOLDERS)
        return { error: `Use at most ${MAX_PLACEHOLDERS} placeholders.` };
    let replacement = '';
    last = 0;
    for (const match of replace.matchAll(PLACEHOLDER)) {
        const index = names.indexOf(match[1]);
        if (index < 0) {
            return { error: names.length ? `{${match[1]}} isn't in Find. Placeholders in Find: ${names.map((n) => `{${n}}`).join(', ')}.` : `{${match[1]}} isn't in Find.` };
        }
        replacement += escapeReplacement(replace.slice(last, match.index)) + `\\${index + 1}`;
        last = match.index + match[0].length;
    }
    replacement += escapeReplacement(replace.slice(last));
    return {
        regex,
        replacement,
        // A placeholder at either end counts as a word: its match is word-like.
        startsWithWord: /^\{[A-Za-z_]\w*\}/.test(find) || WORD_CHAR.test(find[0]),
        endsWithWord: /\{[A-Za-z_]\w*\}$/.test(find) || WORD_CHAR.test(find[find.length - 1]),
    };
}
export function findReplaceCommand(options) {
    const { mode, find, replace, matchCase } = options;
    if (!find)
        return { notice: 'Enter the text to find.' };
    let pattern;
    if (mode === 'regex') {
        pattern = { regex: find, replacement: replace, startsWithWord: false, endsWithWord: false };
    }
    else {
        const built = mode === 'placeholders' ? placeholderPattern(find, replace) : literalPattern(find, replace);
        if ('error' in built)
            return built;
        pattern = built;
    }
    let regex = pattern.regex;
    if (options.wholeWords && mode !== 'regex') {
        regex = `${pattern.startsWithWord ? '\\<' : ''}${regex}${pattern.endsWithWord ? '\\>' : ''}`;
    }
    // Line filter: plain text unless in regex mode. Toybox has no /re/I, so
    // ignoring case is done by matching each letter in both cases.
    let address = '';
    const filterText = options.lineFilter === 'all' ? '' : options.lineFilterText;
    if (filterText) {
        address = mode === 'regex' ? filterText : matchCase ? escapeRegex(filterText) : escapeRegexIgnoringCase(filterText);
    }
    const d = pickDelimiter(regex, pattern.replacement, address);
    const addressPart = address
        ? `${d === '/' ? '/' : `\\${d}`}${address}${d}${options.lineFilter === 'not-containing' ? '!' : ''}`
        : '';
    const script = `${addressPart}s${d}${regex}${d}${pattern.replacement}${d}g${matchCase ? '' : 'I'}`;
    const notice = d === '\x01'
        ? 'Your text uses every usual sed delimiter, so the command uses an invisible control character instead. It works here and in GNU sed, but may not survive copying into a terminal.'
        : undefined;
    return { stages: [{ script, flags: ['-E'] }], notice };
}
//# sourceMappingURL=find-replace-script.js.map