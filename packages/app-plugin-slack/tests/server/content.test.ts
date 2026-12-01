import { describe, expect, it } from 'vitest';

import { mentionedUsers, slackWords } from '../../server/content.js';

const words = (
  text: string,
  options: { fileCount?: number; names?: [string, string][] } = {},
) =>
  slackWords({
    text,
    fileCount: options.fileCount ?? 0,
    botUserId: 'UBOT',
    names: new Map(options.names ?? []),
    attachmentNote: '[file]',
  });

describe('what a Slack message says', () => {
  it('drops the bot and names other people', () => {
    expect(mentionedUsers('<@UBOT> hi <@UA> <@UA|sam>')).toEqual([
      'UBOT',
      'UA',
    ]);
    expect(
      words('<@UBOT> ask <@UA> or <@UB|bo> or <@UC>', {
        names: [['UA', 'Li Si']],
      }),
    ).toBe('ask @Li Si or @bo or @UC');
  });

  it('reads links, channels, broadcasts and escapes', () => {
    expect(words('<https://a.test|docs> and <https://b.test>')).toBe(
      'docs (https://a.test) and https://b.test',
    );
    expect(words('<https://a.test|https://a.test>')).toBe('https://a.test');
    expect(words('in <#C1|ops> <#C2> <!here> <!subteam^S1|@oncall>')).toBe(
      'in #ops  @here @oncall',
    );
    expect(words('a &lt; b &amp;&amp; c &gt; d')).toBe('a < b && c > d');
  });

  it('says a file exists, even with nothing else said', () => {
    expect(words('', { fileCount: 1 })).toBe('[file]');
    expect(words('<@UBOT>')).toBe('');
  });
});
