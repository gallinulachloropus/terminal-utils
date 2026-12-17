// Turns ImageMagick's error output into short messages for people.
/** ImageMagick's reason codes, grouped by what they mean for the user. */
const UNSUPPORTED = ['NoDecodeDelegateForThisImageFormat', 'NoEncodeDelegateForThisImageFormat'];
const DAMAGED = [
    'ImproperImageHeader',
    'InsufficientImageDataInFile',
    'CorruptImage',
    'NegativeOrZeroImageSize',
    'UnableToReadImageData',
    'NotAJPEGFile',
    'ImageTypeNotSupported',
    'UnexpectedEndOfFile',
];
const TOO_LARGE = [
    'MemoryAllocationFailed',
    'CacheResourcesExhausted',
    'WidthOrHeightExceedsLimit',
    'TooMuchImageDataInFile',
    'ResourceLimitError',
];
/**
 * One message line looks like:
 *   magick: NoDecodeDelegateForThisImageFormat `input.heic' @ error/constitute.c/...
 *   magick: Premature end of JPEG file `input.jpg' @ warning/jpeg.c/...
 * This returns the part between "magick: " and the file name.
 */
function reasons(stderr) {
    return stderr
        .split('\n')
        .map((line) => line.replace(/^magick: /, '').replace(/\s*[`'][^`']*'.*$/, '').replace(/\s*@ .*$/, '').trim())
        .filter(Boolean);
}
/** A message for a failed command (nonzero exit code or no output). */
export function describeFailure(stderr) {
    const all = reasons(stderr);
    if (all.some((r) => UNSUPPORTED.includes(r)))
        return "This file type isn't supported.";
    if (all.some((r) => TOO_LARGE.includes(r)))
        return 'This image is too large to process in your browser.';
    if (all.some((r) => DAMAGED.includes(r)))
        return "This file is damaged or isn't an image.";
    return all.at(-1) ?? 'ImageMagick failed without saying why.';
}
/** A message for an exception from the WebAssembly runtime itself. */
export function describeCrash(message) {
    // Emscripten aborts with "OOM" or "Cannot enlarge memory" when the 4 GB limit
    // (or the browser's own, lower limit) is reached.
    if (/OOM|enlarge memory|out of memory|Array buffer allocation failed/i.test(message)) {
        return 'This image is too large to process in your browser.';
    }
    return message;
}
/**
 * A note for a command that succeeded despite a damaged input, such as a
 * truncated JPEG. Other warnings (like libpng's "known incorrect sRGB
 * profile", which is common and harmless) are ignored.
 */
export function describeWarnings(stderr) {
    const damage = reasons(stderr).find((r) => /corrupt|premature end|truncat|CRC error|InsufficientImageData/i.test(r));
    return damage ? `The file seems to be damaged (${damage}), so part of the image may be missing.` : null;
}
//# sourceMappingURL=magick-messages.js.map