// Turns the Image Converter's options into a magick command.
import { shellQuote } from '../../toybox/shell-quote.js';
export const FORMATS = {
    jpeg: { name: 'JPEG', extension: 'jpg' },
    png: { name: 'PNG', extension: 'png' },
    webp: { name: 'WebP', extension: 'webp' },
    gif: { name: 'GIF', extension: 'gif' },
};
const MAX_DIMENSION = 16000;
const MAX_PERCENT = 1000;
/** Why the resize options can't be used, or null if they can. */
export function resizeError(resize) {
    const valid = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
    switch (resize.by) {
        case 'percent':
            return valid(resize.percent, MAX_PERCENT) ? null : `Enter a percentage from 1 to ${MAX_PERCENT}.`;
        case 'width':
            return valid(resize.width, MAX_DIMENSION) ? null : `Enter a width from 1 to ${MAX_DIMENSION.toLocaleString()} pixels.`;
        case 'height':
            return valid(resize.height, MAX_DIMENSION) ? null : `Enter a height from 1 to ${MAX_DIMENSION.toLocaleString()} pixels.`;
        case 'box':
            return valid(resize.width, MAX_DIMENSION) && valid(resize.height, MAX_DIMENSION)
                ? null
                : `Enter a width and height from 1 to ${MAX_DIMENSION.toLocaleString()} pixels.`;
    }
}
/** -resize and, to fill a box, the crop to its exact size. */
function resizeArgs(resize) {
    // ">" only shrinks: images already smaller than the target are left alone.
    const shrinkOnly = resize.noEnlarge ? '>' : '';
    switch (resize.by) {
        case 'percent': return ['-resize', `${resize.percent}%`];
        case 'width': return ['-resize', `${resize.width}x${shrinkOnly}`];
        case 'height': return ['-resize', `x${resize.height}${shrinkOnly}`];
        case 'box': {
            const box = `${resize.width}x${resize.height}`;
            if (resize.fit === 'stretch')
                return ['-resize', `${box}!`];
            // "^" resizes until the image covers the box; -extent then crops the
            // overflow evenly from both sides, and +repage resets the canvas.
            if (resize.fit === 'fill')
                return ['-resize', `${box}^`, '-gravity', 'center', '-extent', box, '+repage'];
            return ['-resize', `${box}${shrinkOnly}`];
        }
    }
}
/** The format of an input file, from its MIME type. */
function inputFormat(file) {
    switch (file.type) {
        case 'image/jpeg': return 'jpeg';
        case 'image/png': return 'png';
        case 'image/webp': return 'webp';
        case 'image/gif': return 'gif';
        default: return null;
    }
}
export function outputFormat(file, options) {
    switch (options.format) {
        case 'keep': return inputFormat(file) ?? 'png';
        case 'webp-swap': return inputFormat(file) === 'webp' ? options.webpTo : 'webp';
        default: return options.format;
    }
}
/**
 * photo.jpg -> photo.webp, or photo-compressed.jpg when the format doesn't
 * change, or photo-resized.jpg when resizing.
 */
export function outputName(file, format, resized = false) {
    const base = file.name.replace(/\.[^.]+$/, '') || 'image';
    const suffix = resized ? '-resized' : inputFormat(file) === format ? '-compressed' : '';
    return `${base}${suffix}.${FORMATS[format].extension}`;
}
/** The options between the input and output file names. */
function convertArgs(format, options, animated) {
    // Rotate the pixels to match the camera's orientation tag, so the image
    // still displays the right way up once the tag is removed.
    const args = ['-auto-orient'];
    if (options.resize) {
        // Animation frames are often stored as just the part that changed;
        // -coalesce makes each one a full picture first so they resize alike.
        if (animated)
            args.push('-coalesce');
        args.push(...resizeArgs(options.resize));
    }
    if (options.removeMetadata) {
        // For PNG, ImageMagick writes EXIF fields (including GPS) as text chunks,
        // which only -strip removes. -strip also removes the colour profile, so
        // for other formats remove everything except the colour profile instead.
        if (format === 'png')
            args.push('-strip');
        else
            args.push('+profile', '!icc,*', '+set', 'comment');
    }
    switch (format) {
        case 'jpeg':
            // JPEG has no transparency; put transparent areas on white, not black.
            args.push('-background', 'white', '-alpha', 'remove', '-alpha', 'off', '-quality', String(options.quality));
            break;
        case 'webp':
            args.push('-quality', String(options.quality));
            break;
        case 'png':
            // Maximum zlib compression: still lossless, and rarely much slower.
            if (options.reduceColors)
                args.push('-colors', '256');
            args.push('-define', 'png:compression-level=9');
            break;
        case 'gif':
            // ImageMagick reduces to 256 colours automatically. After -coalesce,
            // store frames as just their changes again, or the file balloons.
            if (options.resize && animated)
                args.push('-layers', 'Optimize');
            break;
    }
    return args;
}
/**
 * Builds the job to run and the equivalent command to show. The job uses
 * simple file names: ImageMagick gives special meaning to names containing
 * characters like [ ] : @, which real file names can contain.
 */
export function convertCommand(file, options) {
    const format = outputFormat(file, options);
    // Animations stay animated between GIF and WebP. Otherwise take only the
    // first image, or ImageMagick writes one file per frame (or per layer, for
    // Photoshop files, where [0] is the flattened image).
    const animated = (inputFormat(file) === 'gif' || inputFormat(file) === 'webp') && (format === 'gif' || format === 'webp');
    const frame = animated ? '' : '[0]';
    const extension = file.name.match(/\.([a-z0-9]{1,5})$/i)?.[1]?.toLowerCase() ?? 'img';
    const inputPath = `input.${extension}`;
    const outputPath = `output.${FORMATS[format].extension}`;
    const args = convertArgs(format, options, animated);
    const name = outputName(file, format, !!options.resize);
    return {
        job: { args: [inputPath + frame, ...args, outputPath], inputs: [{ path: inputPath, file }], outputPath },
        command: ['magick', shellQuote(file.name + frame), ...args.map(shellQuote), shellQuote(name)].join(' '),
    };
}
//# sourceMappingURL=convert-command.js.map