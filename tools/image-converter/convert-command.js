// Turns the Image Converter's options into a magick command.
import { shellQuote } from '../../toybox/shell-quote.js';
export const FORMATS = {
    jpeg: { name: 'JPEG', extension: 'jpg' },
    png: { name: 'PNG', extension: 'png' },
    webp: { name: 'WebP', extension: 'webp' },
    gif: { name: 'GIF', extension: 'gif' },
};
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
/** photo.jpg -> photo.webp, or photo-compressed.jpg when the format doesn't change. */
export function outputName(file, format) {
    const base = file.name.replace(/\.[^.]+$/, '') || 'image';
    const suffix = inputFormat(file) === format ? '-compressed' : '';
    return `${base}${suffix}.${FORMATS[format].extension}`;
}
/** The options between the input and output file names. */
function convertArgs(format, options) {
    // Rotate the pixels to match the camera's orientation tag, so the image
    // still displays the right way up once the tag is removed.
    const args = ['-auto-orient'];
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
            break; // ImageMagick reduces to 256 colours automatically.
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
    const args = convertArgs(format, options);
    return {
        job: { args: [inputPath + frame, ...args, outputPath], inputs: [{ path: inputPath, file }], outputPath },
        command: ['magick', shellQuote(file.name + frame), ...args.map(shellQuote), shellQuote(outputName(file, format))].join(' '),
    };
}
//# sourceMappingURL=convert-command.js.map