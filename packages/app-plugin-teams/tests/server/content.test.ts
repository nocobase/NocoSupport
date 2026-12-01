import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { teamsAppPackage, teamsManifest } from '../../server/app-package.js';
import {
  fitMessage,
  teamsWords,
  withoutMentions,
} from '../../server/content.js';

const words = (text: string, fileCount = 0) =>
  teamsWords({
    text,
    fileCount,
    attachmentNote: '[Attachment not synced; see the group]',
  });

describe('teamsWords', () => {
  it('keeps other people’s mentions as names and takes out the bot’s', () => {
    expect(
      words(withoutMentions('<at>Bot</at> ask <at>Pat</at>', ['<at>Bot</at>'])),
    ).toBe('ask @Pat');
  });

  it('reads markup and entities, and leaves other angle brackets alone', () => {
    expect(
      words(
        '<p>a&nbsp;&amp; b<br/>c &lt;d&gt;</p><attachment id="1"></attachment> x<y>',
      ),
    ).toBe('a & b\nc <d> x<y>');
  });

  it('says a file exists, and only a mention is nothing said', () => {
    expect(words('look', 1)).toBe(
      'look\n[Attachment not synced; see the group]',
    );
    expect(words('  ')).toBe('');
  });
});

describe('fitMessage', () => {
  it('leaves what fits alone', () => {
    expect(fitMessage('short', 80)).toBe('short');
  });

  it('cuts by bytes and not through a character', () => {
    const cut = fitMessage('好'.repeat(100), 80);
    expect(Buffer.byteLength(cut)).toBeLessThanOrEqual(80);
    expect(cut.endsWith('好…')).toBe(true);
  });
});

describe('the app package', () => {
  const input = {
    appId: '11111111-1111-1111-1111-111111111111',
    origin: 'https://support.example.test',
  };

  it('asks for the team scope and to read channels, as this bot', () => {
    expect(teamsManifest(input)).toMatchObject({
      id: input.appId,
      bots: [{ botId: input.appId, scopes: ['team'] }],
      webApplicationInfo: { id: input.appId },
      authorization: {
        permissions: {
          resourceSpecific: [
            { name: 'ChannelMessage.Read.Group', type: 'Application' },
            { name: 'File.Read.Group', type: 'Application' },
          ],
        },
      },
      developer: { websiteUrl: input.origin },
    });
  });

  it('holds the manifest and two PNG icons at its root', () => {
    const files = unzipSync(teamsAppPackage(input));
    expect(Object.keys(files).sort()).toEqual([
      'color.png',
      'manifest.json',
      'outline.png',
    ]);
    const png = [0x89, 0x50, 0x4e, 0x47];
    expect([...files['color.png'].slice(0, 4)]).toEqual(png);
    expect([...files['outline.png'].slice(0, 4)]).toEqual(png);
    // Teams asks for 192 and 32 pixels; the width is at byte 16 of a PNG.
    expect(Buffer.from(files['color.png']).readUInt32BE(16)).toBe(192);
    expect(Buffer.from(files['outline.png']).readUInt32BE(16)).toBe(32);
    const manifest = JSON.parse(
      new TextDecoder().decode(files['manifest.json']),
    ) as { description: { short: string } };
    expect(manifest.description.short.length).toBeLessThanOrEqual(80);
  });
});
