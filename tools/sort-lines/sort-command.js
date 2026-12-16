// Turns the Sort Lines form into toybox sort arguments.
export function sortCommand(options) {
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