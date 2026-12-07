import { describe, expect, it } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import zhCN from '../../client/locales/zh-CN.js';
import { NOTIFICATION_TYPES } from '../../server/support/inbox.js';
import {
  KIND_CATEGORIES,
  KIND_SHARED_TEXT,
  KIND_TEXT,
  supportNotificationKinds,
} from '../../server/support/notification-kinds.js';

type Text = { ns: string; key: string; defaultValue: string };

/** Reads `a.b.c` from a locale resource. */
const lookup = (resource: object, key: string): unknown =>
  key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === 'object'
          ? (node as Record<string, unknown>)[part]
          : undefined,
      resource,
    );

const texts = (kind: Record<string, unknown>): Text[] =>
  [
    kind.contributorLabel,
    kind.category,
    kind.name,
    kind.trigger,
    kind.recipients,
    kind.businessRule,
    kind.languagePolicy,
    ...(kind.variables as { description: unknown }[]).map(
      (variable) => variable.description,
    ),
  ] as Text[];

describe('support notification kinds', () => {
  const kinds = supportNotificationKinds(
    (_locale, type) => ({ title: type, body: type }),
    ['en-US', 'zh-CN'],
  );

  it('registers every type once, always delivered in the inbox', () => {
    expect(kinds.map((kind) => kind.id)).toEqual(
      NOTIFICATION_TYPES.map((type) => `support.${type}`),
    );
    for (const kind of kinds)
      expect(kind.channels).toEqual({ 'in-app': 'required' });
    expect(Object.keys(KIND_TEXT).sort()).toEqual(
      [...NOTIFICATION_TYPES].sort(),
    );
  });

  it('keeps each default equal to the English locale, and has its Chinese', () => {
    for (const kind of kinds)
      for (const text of texts(kind as unknown as Record<string, unknown>)) {
        expect(text.ns).toBe('nocosupport');
        expect({ key: text.key, value: lookup(enUS, text.key) }).toEqual({
          key: text.key,
          value: text.defaultValue,
        });
        expect({
          key: text.key,
          translated: typeof lookup(zhCN, text.key) === 'string',
        }).toEqual({ key: text.key, translated: true });
      }
    expect(Object.keys(KIND_CATEGORIES)).toHaveLength(5);
    expect(KIND_SHARED_TEXT.contributor).toBe('NocoSupport');
  });

  it('passes the recorded wording through as the message', async () => {
    const [kind] = kinds;
    expect(
      await kind!.content({
        locale: 'en-US',
        data: { title: 'Assigned', body: 'NS-1' },
      }),
    ).toEqual({ title: 'Assigned', body: 'NS-1' });
  });
});
