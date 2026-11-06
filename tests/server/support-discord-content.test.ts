import { describe, expect, it } from 'vitest';

import {
  discordWords,
  splitMessage,
} from '../../server/providers/support-discord/content.js';

const words = (text: string, fileCount = 0) =>
  discordWords({
    text,
    fileCount,
    botUserId: '1',
    names: { '2': 'Pat' },
    locale: 'en-US',
  });

describe('discordWords', () => {
  it('drops the mention of the bot and names other people', () => {
    expect(words('<@1> ask <@!2> or <@3>')).toBe('ask @Pat or @3');
  });

  it('reads what Discord writes in markers', () => {
    expect(
      words('<@&9> in <#8> <a:party:7> <:wave:6> at <t:0:R>, @everyone'),
    ).toBe(
      '@role in #channel :party: :wave: at 1970-01-01T00:00:00.000Z, @everyone',
    );
  });

  it('says a file exists, and only a mention is nothing said', () => {
    expect(words('<@1> look', 2)).toBe(
      'look\n[Attachment not synced; see the group]',
    );
    expect(words('<@1>')).toBe('');
  });
});

describe('splitMessage', () => {
  it('leaves what fits alone, even when empty', () => {
    expect(splitMessage('short')).toEqual(['short']);
    expect(splitMessage('')).toEqual(['']);
  });

  it('cuts at a line first, then at a word', () => {
    expect(splitMessage('aaaa\nbb cc', 7)).toEqual(['aaaa', 'bb cc']);
    expect(splitMessage('aaaa bbbb', 7)).toEqual(['aaaa', 'bbbb']);
  });

  it('cuts anywhere when it has to, but not through a character', () => {
    expect(splitMessage('aaaaaaaaa', 4)).toEqual(['aaaa', 'aaaa', 'a']);
    expect(splitMessage('aaa😀b', 4)).toEqual(['aaa', '😀b']);
  });
});
