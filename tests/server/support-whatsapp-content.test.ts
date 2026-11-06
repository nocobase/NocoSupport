import { describe, expect, it } from 'vitest';

import {
  verifySignature,
  webhookEvents,
} from '../../server/providers/support-whatsapp/channel.js';
import {
  renderTemplate,
  templateMessage,
  templateObstacle,
  templateValue,
  templateVariables,
} from '../../server/providers/support-whatsapp/templates.js';
import {
  samePhone,
  whatsappText,
} from '../../server/providers/support-whatsapp/content.js';

describe('a reply in WhatsApp’s markup', () => {
  it('turns Markdown into what WhatsApp shows', () => {
    expect(whatsappText('# 标题\n**粗** ~~删~~ [链接](https://a.test)')).toBe(
      '*标题*\n*粗* ~删~ 链接 (https://a.test)',
    );
  });

  it('stays within what WhatsApp takes', () => {
    expect(whatsappText('字'.repeat(5000))).toHaveLength(4096);
  });
});

describe('a contact’s phone and a WhatsApp number', () => {
  it('match with or without the country code, but not by chance', () => {
    expect(samePhone('13912345678', '8613912345678')).toBe(true);
    expect(samePhone('+8613912345678', '8613912345678')).toBe(true);
    expect(samePhone('+44 7911 123456', '447911123456')).toBe(true);
    expect(samePhone('13912345679', '8613912345678')).toBe(false);
    expect(samePhone('5678', '8613912345678')).toBe(false);
    expect(samePhone(null, '8613912345678')).toBe(false);
  });
});

describe('the Cloud API layer taken from NocoCRM', () => {
  it('checks the signature against the raw body', () => {
    const body = new TextEncoder().encode('{"a":1}');
    expect(verifySignature('secret', body, undefined)).toBe(false);
    expect(verifySignature('secret', body, 'sha256=00')).toBe(false);
    expect(verifySignature('', body, 'sha256=00')).toBe(false);
  });

  it('reads nothing from what is not WhatsApp’s', () => {
    expect(webhookEvents({ object: 'page', entry: [] }, 'now')).toEqual([]);
  });
});

describe('a message template', () => {
  const body = (text: string) => [{ type: 'BODY', text }];

  it('lists numbered variables by number and named ones as written, each once', () => {
    expect(templateVariables(body('{{2}} {{1}} {{2}} {{10}}'))).toEqual([
      '1',
      '2',
      '10',
    ]);
    expect(templateVariables(body('{{b_name}} {{a}} {{b_name}}'))).toEqual([
      'b_name',
      'a',
    ]);
    expect(templateVariables(body('none'))).toEqual([]);
  });

  it('fills in what it says', () => {
    expect(
      renderTemplate(
        [
          { type: 'HEADER', format: 'TEXT', text: 'H' },
          { type: 'BODY', text: '{{1}}-{{2}}-{{1}}' },
          { type: 'FOOTER', text: 'F' },
        ],
        { 1: 'a', 2: 'b' },
      ),
    ).toBe('H\n\na-b-a\n\nF');
  });

  it('keeps out what cannot be sent on what Meta documents', () => {
    const approved = { status: 'APPROVED', category: 'UTILITY' };
    expect(
      templateObstacle({ ...approved, components: body('ok') }),
    ).toBeNull();
    expect(
      templateObstacle({
        ...approved,
        components: [
          { type: 'HEADER', format: 'TEXT', text: '{{1}}' },
          ...body('x'),
        ],
      }),
    ).toBe('HEADER_VARIABLE');
    expect(
      templateObstacle({
        ...approved,
        components: [{ type: 'CAROUSEL' }, ...body('x')],
      }),
    ).toBe('UNSUPPORTED_COMPONENT');
    expect(templateObstacle({ ...approved, components: [] })).toBe('NO_BODY');
    expect(
      templateObstacle({
        status: 'APPROVED',
        category: 'AUTHENTICATION',
        components: body('x'),
      }),
    ).toBe('NOT_UTILITY');
  });

  it('tidies a value as Meta requires', () => {
    expect(templateValue(' a\n\tb     c ')).toBe('a b c');
  });

  it('sends positional values bare and named ones by name', () => {
    expect(
      templateMessage(
        { name: 'n', language: 'en', parameterFormat: 'POSITIONAL' },
        ['1'],
        { 1: 'x' },
      ).components?.[0].parameters,
    ).toEqual([{ type: 'text', text: 'x' }]);
    expect(
      templateMessage(
        { name: 'n', language: 'en', parameterFormat: 'NAMED' },
        ['a'],
        { a: 'x' },
      ).components?.[0].parameters,
    ).toEqual([{ type: 'text', parameter_name: 'a', text: 'x' }]);
  });
});
