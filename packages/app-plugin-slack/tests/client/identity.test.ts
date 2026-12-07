import type { ConnectionView } from '@nocobase/app-plugin-connections/client';
import { describe, expect, it } from 'vitest';

import { describeSlackIdentity } from '../../client/identity.js';

/** A connection whose last test kept `identity`, with `settings`. */
function connection(
  identity: Record<string, unknown> | null,
  settings: Record<string, unknown> = {},
): ConnectionView {
  return {
    id: 'c1',
    platform: 'slack',
    name: 'Support',
    enabled: true,
    settings,
    identity,
    capabilities: [],
    capabilityChecks: null,
    state: 'ok',
    lastError: null,
    checkedAt: '2026-12-01T00:00:00.000Z',
    failures: 0,
    pausedUntil: null,
    secretsSet: [],
    platformRegistered: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

// Nothing in this line is translated.
const t = (key: string): string => key;

describe('Slack identity line', () => {
  it('names the bot and its workspace', () => {
    expect(
      describeSlackIdentity(
        connection({ name: 'NocoSupport', teamName: 'Acme' }),
        t,
      ),
    ).toBe('NocoSupport · Acme');
    expect(describeSlackIdentity(connection({ name: 'NocoSupport' }), t)).toBe(
      'NocoSupport',
    );
  });

  it('says nothing before a test has read the bot', () => {
    expect(describeSlackIdentity(connection({ teamName: 'Acme' }), t)).toBeNull();
    expect(describeSlackIdentity(connection(null), t)).toBeNull();
  });
});
