import { expect, it } from 'vitest';

import { inlineImage } from '../../server/providers/support-teams/inline-image.js';
import { TEAMS_IMAGE_BYTES } from '../../server/support/im-outbox.js';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFYkAAAAASUVORK5CYII=',
  'base64',
);
const gif = Buffer.from(
  '47494638396101000100800000000000ffffff2c00000000010001000002024401003b',
  'hex',
);
// SOI, baseline frame header for a 1x1 image, and EOI. The validator reads geometry without decoding pixels.
const jpeg = Buffer.from('ffd8ffc0000b080001000101011100ffd9', 'hex');

it('accepts bounded PNG, JPEG and one-frame GIF headers, including maximum dimensions', () => {
  expect(inlineImage(png, 'image/png')).toBe(true);
  expect(inlineImage(jpeg, 'image/jpeg')).toBe(true);
  expect(inlineImage(gif, 'image/gif')).toBe(true);
  const boundary = Buffer.from(png);
  boundary.writeUInt32BE(1024, 16);
  boundary.writeUInt32BE(1024, 20);
  expect(inlineImage(boundary, 'image/png')).toBe(true);
  // 60 KB: the integration's own cautious cap for an inline image, below the 1 MB Microsoft documents.
  expect(TEAMS_IMAGE_BYTES).toBe(60 * 1024);
  expect(Math.ceil(TEAMS_IMAGE_BYTES / 3) * 4).toBeLessThanOrEqual(80 * 1024);
  const sizeBoundary = Buffer.alloc(TEAMS_IMAGE_BYTES);
  png.copy(sizeBoundary);
  expect(inlineImage(sizeBoundary, 'image/png')).toBe(true);
});

it('refuses oversized, malformed, unsupported and animated images without throwing', () => {
  const wide = Buffer.from(png);
  wide.writeUInt32BE(1025, 16);
  const tall = Buffer.from(png);
  tall.writeUInt32BE(1025, 20);
  const empty = Buffer.from(png);
  empty.writeUInt32BE(0, 20);
  const animated = Buffer.concat([gif.subarray(0, -1), gif.subarray(19)]);
  for (const [bytes, mime] of [
    [wide, 'image/png'],
    [tall, 'image/png'],
    [empty, 'image/png'],
    [Buffer.alloc(TEAMS_IMAGE_BYTES + 1), 'image/png'],
    [animated, 'image/gif'],
    [gif.subarray(0, -2), 'image/gif'],
    [png, 'image/webp'],
    [Buffer.from('<svg/>'), 'image/svg+xml'],
    [png, 'image/jpeg'],
    [Buffer.from([0xff]), 'image/jpeg'],
    [Buffer.from('ffd8ffe000ff', 'hex'), 'image/jpeg'],
    [Buffer.alloc(0), 'image/png'],
  ] as const)
    expect(inlineImage(bytes, mime)).toBe(false);
});
