// Turns the Extract Columns form into a toybox cut pipeline.
const ITEM = /^(\d+(-\d*)?|-\d+)$/;
/** Validates and normalizes a list like " 1, 3-4 " to "1,3-4". */
export function parseList(list) {
    const items = list.split(',').map((item) => item.replace(/\s+/g, ''));
    if (items.every((item) => item === ''))
        return { error: 'Enter the columns to keep, such as 1,3.' };
    for (const item of items) {
        if (!ITEM.test(item))
            return { error: `"${item}" isn't a column number or range. Use numbers like 1,3 or ranges like 2-4.` };
        const [from, to] = item.split('-').map((n) => (n === '' ? null : Number(n)));
        if (from === 0 || to === 0)
            return { error: 'Columns are numbered from 1.' };
        if (from !== null && to !== null && to !== undefined && to < from)
            return { error: `In "${item}", the range runs backwards.` };
    }
    return { list: items.join(',') };
}
export function cutCommand(options) {
    // An empty field is a prompt, not a mistake: it's empty while typing.
    if (!options.list.replace(/[\s,]/g, '')) {
        return { notice: options.separator === 'characters' ? 'Enter the characters to keep, such as 1-10.' : 'Enter the columns to keep, such as 1,3.' };
    }
    const parsed = parseList(options.list);
    if ('error' in parsed)
        return parsed;
    const order = options.keepOrder ? ['-D'] : [];
    if (options.separator === 'characters') {
        return { stages: [{ command: 'cut', args: [...order, '-c', parsed.list] }] };
    }
    // Lines without the separator are removed first. They're usually blank, and
    // toybox cut mishandles them when more than one column is selected.
    // "Spaces" becomes single spaces first: the ends are trimmed so leading
    // spaces don't count as an empty first column, and runs become one space.
    const spaces = options.separator === 'spaces';
    const separator = spaces ? ' ' : options.separator;
    const prepare = spaces
        ? 's/^[[:space:]]*//;s/[[:space:]]*$//;s/[[:space:]][[:space:]]*/ /g;/ /!d'
        : `/${separator}/!d`;
    const stages = [
        { command: 'sed', args: [prepare] },
        { command: 'cut', args: [...order, '-d', separator, '-f', parsed.list] },
    ];
    // cut -O only changes the separator between listed columns, not inside a
    // range like 1-3, so swap separators afterwards. Fields never contain the
    // separator, so every one left in the output is between two columns.
    const output = options.outputSeparator === 'same' ? separator : options.outputSeparator;
    if (output !== separator)
        stages.push({ command: 'sed', args: [`s/${separator}/${output}/g`] });
    return { stages };
}
//# sourceMappingURL=cut-command.js.map