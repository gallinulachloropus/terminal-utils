/** Quotes a value for a POSIX shell, leaving simple words unquoted. */
export function shellQuote(value) {
    if (/^[\w./,:=+@%-]+$/.test(value))
        return value;
    // A tab is invisible inside '…', so use bash's $'…' form, which spells it \t.
    if (value.includes('\t')) {
        const escaped = value.replace(/[\\']/g, '\\$&').replace(/\t/g, '\\t').replace(/\n/g, '\\n');
        return `$'${escaped}'`;
    }
    return `'${value.replace(/'/g, `'\\''`)}'`;
}
//# sourceMappingURL=shell-quote.js.map