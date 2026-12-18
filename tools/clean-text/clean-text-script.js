// Turns the Clean Up Text form into a sed pipeline: line-by-line cleanup
// first, then (optionally) joining lines in a second pass.
export function cleanTextCommand(options) {
    const perLine = [];
    if (options.trim)
        perLine.push('s/^[[:space:]]+//', 's/[[:space:]]+$//');
    if (options.collapseSpaces)
        perLine.push('s/[[:blank:]]{2,}/ /g');
    const emptyLines = options.lineBreaks === 'join' ? 'remove' : options.lineBreaks === 'paragraphs' ? 'keep' : options.emptyLines;
    if (emptyLines === 'remove')
        perLine.push('/^[[:space:]]*$/d');
    const stages = perLine.length ? [{ script: perLine.join(';'), flags: ['-E'] }] : [];
    // A whole-text pass like the joins below: runs of empty lines at the start,
    // between lines and at the end each become one empty line. (The usual
    // line-by-line N;D idiom loses the empty line entirely in toybox when
    // there are exactly two, because D leaves an empty pattern space.)
    if (emptyLines === 'squeeze') {
        stages.push({ script: ':a;N;$!ba;s/^([[:space:]]*\\n)+/\\n/;s/\\n([[:space:]]*\\n)+/\\n\\n/g;s/\\n[[:space:]]*$/\\n/', flags: ['-E'] });
    }
    // Joining reads the whole text into one buffer (:a;N;$!ba), then replaces
    // line breaks, absorbing spaces around them so words don't get doubled gaps.
    const joiner = options.joinWithSpace ? ' ' : '';
    if (options.lineBreaks === 'join') {
        stages.push({ script: `:a;N;$!ba;s/[[:blank:]]*\\n[[:blank:]]*/${joiner}/g`, flags: ['-E'] });
    }
    else if (options.lineBreaks === 'paragraphs') {
        // Normalise runs of empty lines to one paragraph break, then join single
        // line breaks (repeating, since each pass can't overlap matches).
        stages.push({
            script: `:a;N;$!ba;s/\\n[[:space:]]*\\n/\\n\\n/g;:j;s/([^\\n])[[:blank:]]*\\n[[:blank:]]*([^\\n])/\\1${joiner}\\2/g;tj`,
            flags: ['-E'],
        });
    }
    if (!stages.length)
        return { notice: 'Choose at least one option above.' };
    return { stages };
}
//# sourceMappingURL=clean-text-script.js.map