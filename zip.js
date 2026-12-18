// Builds a .zip of files for "Download all". Files are stored without
// compression: the images going in are already compressed, so deflating them
// again would cost time and save almost nothing.
const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++)
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        table[n] = c >>> 0;
    }
    return table;
})();
function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes)
        crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
}
/** "photo.jpg" twice becomes "photo.jpg" and "photo (2).jpg". */
function uniqueNames(names) {
    const used = new Set();
    return names.map((name) => {
        let candidate = name;
        const match = name.match(/^(.*?)(\.[^.]*)?$/);
        for (let i = 2; used.has(candidate.toLowerCase()); i++)
            candidate = `${match[1]} (${i})${match[2] ?? ''}`;
        used.add(candidate.toLowerCase());
        return candidate;
    });
}
/** MS-DOS time and date, as zip headers store them. */
function dosDateTime(date) {
    return {
        time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
        date: ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
    };
}
export async function zipFiles(entries) {
    const encoder = new TextEncoder();
    const now = dosDateTime(new Date());
    const names = uniqueNames(entries.map((entry) => entry.name));
    const parts = [];
    const central = [];
    let offset = 0;
    for (const [i, entry] of entries.entries()) {
        const name = encoder.encode(names[i]);
        const data = new Uint8Array(await entry.data.arrayBuffer());
        const crc = crc32(data);
        const local = new DataView(new ArrayBuffer(30));
        local.setUint32(0, 0x04034b50, true); // Local file header signature
        local.setUint16(4, 20, true); // Version needed (2.0)
        local.setUint16(6, 0x0800, true); // Flags: names are UTF-8
        local.setUint16(8, 0, true); // Method: stored
        local.setUint16(10, now.time, true);
        local.setUint16(12, now.date, true);
        local.setUint32(14, crc, true);
        local.setUint32(18, data.length, true); // Compressed size
        local.setUint32(22, data.length, true); // Uncompressed size
        local.setUint16(26, name.length, true);
        local.setUint16(28, 0, true); // Extra field length
        parts.push(local.buffer, name, data);
        const header = new DataView(new ArrayBuffer(46 + name.length));
        header.setUint32(0, 0x02014b50, true); // Central directory signature
        header.setUint16(4, 20, true); // Version made by
        header.setUint16(6, 20, true); // Version needed
        header.setUint16(8, 0x0800, true);
        header.setUint16(10, 0, true);
        header.setUint16(12, now.time, true);
        header.setUint16(14, now.date, true);
        header.setUint32(16, crc, true);
        header.setUint32(20, data.length, true);
        header.setUint32(24, data.length, true);
        header.setUint16(28, name.length, true);
        // Extra and comment lengths, disk number and attributes stay 0.
        header.setUint32(42, offset, true); // Offset of the local header
        const headerBytes = new Uint8Array(header.buffer);
        headerBytes.set(name, 46);
        central.push(headerBytes);
        offset += 30 + name.length + data.length;
    }
    const centralSize = central.reduce((size, header) => size + header.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); // End of central directory signature
    end.setUint16(8, entries.length, true); // Entries on this disk
    end.setUint16(10, entries.length, true); // Entries in total
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true); // Offset of the central directory
    return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}
//# sourceMappingURL=zip.js.map