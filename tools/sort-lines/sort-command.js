// Turns the Sort Lines form into toybox sort arguments.
/**
 * Removes duplicate lines, keeping the first of each in its place: number the
 * lines, sort by text then number, keep the first of each run of equal text,
 * then put them back in number order and drop the numbers. (sort -u alone
 * can't do it: toybox's sort isn't stable, so it may keep a later copy.)
 */
function dedupeInPlace(ignoreCase) {
    return {
        stages: [
            { command: 'sed', args: ['='] },
            { command: 'sed', args: ['N;s/\\n/\t/'] },
            { command: 'sort', args: ['-t', '\t', ...(ignoreCase ? ['-f'] : []), '-k', '2', '-k', '1,1n'] },
            { command: 'uniq', args: ['-f', '1', ...(ignoreCase ? ['-i'] : [])] },
            { command: 'sort', args: ['-n'] },
            { command: 'cut', args: ['-f', '2-'] },
        ],
    };
}
export function sortCommand(options) {
    if (options.unique && options.keepOrder)
        return dedupeInPlace(options.ignoreCase);
    const args = [];
    if (options.order === 'numeric')
        args.push('-n');
    if (options.order === 'natural')
        args.push('-V');
    // Case doesn't matter to numbers, and toybox's -V ignores -f.
    if (options.ignoreCase && options.order === 'alphabetical')
        args.push('-f');
    if (options.ignoreLeadingSpaces)
        args.push('-b');
    if (options.reverse)
        args.push('-r');
    if (options.unique)
        args.push('-u');
    if (options.column !== null) {
        if (!Number.isInteger(options.column) || options.column < 1) {
            return { error: 'Enter a column number of 1 or more.' };
        }
        if (options.separator !== 'whitespace')
            args.push('-t', options.separator);
        // N,N: compare only that column, not from it to the end of the line.
        args.push('-k', `${options.column},${options.column}`);
    }
    return { stages: [{ command: 'sort', args }] };
}
//# sourceMappingURL=sort-command.js.map