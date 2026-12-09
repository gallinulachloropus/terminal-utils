// Helpers for turning user-typed text into sed (extended regex, -E) syntax.
const ERE_SPECIAL = /[\\.[\]()*+?{}^$|]/g;
/** Escapes text so an extended regular expression matches it literally. */
export function escapeRegex(text) {
    return text.replace(ERE_SPECIAL, '\\$&');
}
/**
 * Like escapeRegex, but matches letters in either case by writing them as
 * bracket pairs ("cat" → "[cC][aA][tT]"). For addresses like /re/, where
 * toybox sed has no case-insensitive flag.
 */
export function escapeRegexIgnoringCase(text) {
    return Array.from(text, (ch) => {
        const lower = ch.toLowerCase();
        const upper = ch.toUpperCase();
        if (lower !== upper && lower.length === 1 && upper.length === 1)
            return `[${lower}${upper}]`;
        return escapeRegex(ch);
    }).join('');
}
/** A bracket expression matching one or more characters other than `ch`. */
export function notCharRun(ch) {
    // Inside brackets "]" must come first and backslash is literal (POSIX).
    return `[^${ch}]+`;
}
/** Escapes text for the replacement part of s///: "\", "&" and newlines. */
export function escapeReplacement(text) {
    return text.replace(/[\\&]/g, '\\$&').replace(/\n/g, '\\n');
}
const DELIMITERS = ['/', '|', '#', ',', ':', '@', '%', '~', '='];
/**
 * Picks a delimiter for s/// and /re/ that appears in none of the parts, so
 * the parts never need escaping. "/" is preferred, as people expect it.
 */
export function pickDelimiter(...parts) {
    return DELIMITERS.find((d) => parts.every((part) => !part.includes(d))) ?? '\x01';
}
/** Quotes a value for a POSIX shell, leaving simple words unquoted. */
export function shellQuote(value) {
    if (/^[\w./-]+$/.test(value))
        return value;
    return `'${value.replace(/'/g, `'\\''`)}'`;
}
//# sourceMappingURL=sed-escape.js.map