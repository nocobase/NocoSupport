/**
 * The largest image sent inline in a reply. Microsoft documents inline images up to 1 MB and keeps base64 images out of its
 * 100 KB message limit; 60 KB is a cautious cap until larger images are tried on a real tenant, not a Teams limit.
 */
export const TEAMS_IMAGE_BYTES: number = 60 * 1024;

/**
 * Check documented format and geometry limits. The 60 KB size cap is this integration’s conservative choice,
 * below Microsoft’s 1 MB inline limit; base64 images are excluded from the text message size limit.
 * Images that cannot go inline can use the separately authorized Graph document path.
 */
export function inlineImage(bytes: Uint8Array, mimeType: string): boolean {
  if (!bytes.length || bytes.length > TEAMS_IMAGE_BYTES) return false;
  const data = Buffer.from(bytes);
  let width = 0;
  let height = 0;
  if (
    mimeType === 'image/png' &&
    data.length >= 24 &&
    data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) &&
    data.toString('ascii', 12, 16) === 'IHDR'
  ) {
    width = data.readUInt32BE(16);
    height = data.readUInt32BE(20);
  } else if (
    mimeType === 'image/jpeg' &&
    data.length >= 2 &&
    data.readUInt16BE(0) === 0xffd8
  ) {
    let offset = 2;
    while (offset + 4 <= data.length) {
      if (data[offset++] !== 0xff) return false;
      while (data[offset] === 0xff) offset++;
      const marker = data[offset++];
      if (marker === 0xda || marker === 0xd9) break;
      const length = offset + 2 <= data.length ? data.readUInt16BE(offset) : 0;
      if (length < 2 || offset + length > data.length) return false;
      if (
        [
          0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd,
          0xce, 0xcf,
        ].includes(marker)
      ) {
        if (length < 8) return false;
        height = data.readUInt16BE(offset + 3);
        width = data.readUInt16BE(offset + 5);
        break;
      }
      offset += length;
    }
  } else if (
    mimeType === 'image/gif' &&
    data.length >= 13 &&
    ['GIF87a', 'GIF89a'].includes(data.toString('ascii', 0, 6))
  ) {
    width = data.readUInt16LE(6);
    height = data.readUInt16LE(8);
    let offset = 13 + (data[10] & 0x80 ? 3 * (1 << ((data[10] & 7) + 1)) : 0);
    let frames = 0;
    let ended = false;
    // Skip length-prefixed data blocks, rather than counting bytes inside compressed image data as frames.
    const skipBlocks = () => {
      while (offset < data.length) {
        const length = data[offset++];
        if (!length) return true;
        offset += length;
      }
      return false;
    };
    while (offset < data.length) {
      const marker = data[offset++];
      if (marker === 0x3b) {
        ended = true;
        break;
      }
      if (marker === 0x21) {
        offset++; // Extension label.
        if (!skipBlocks()) return false;
      } else if (marker === 0x2c) {
        if (++frames > 1 || offset + 9 > data.length) return false;
        const flags = data[offset + 8];
        offset += 9 + (flags & 0x80 ? 3 * (1 << ((flags & 7) + 1)) : 0);
        offset++; // LZW minimum code size.
        if (!skipBlocks()) return false;
      } else return false;
    }
    if (!ended || frames !== 1) return false;
  }
  return width > 0 && height > 0 && width <= 1024 && height <= 1024;
}
