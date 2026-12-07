import type { ConnectionView } from '@nocobase/app-plugin-connections/client';
import { describe, expect, it } from 'vitest';

import { describeJiraIdentity } from '../../client/identity.js';

/** A connection whose last test kept `identity`, with `settings`. */
function connection(
  identity: Record<string, unknown> | null,
  settings: Record<string, unknown> = {},
): ConnectionView {
  return {
    id: 'c1',
    platform: 'jira',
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

describe('Jira identity line', () => {
  it('gives the account and the host of its site', () => {
    expect(
      describeJiraIdentity(
        connection(
          { login: 'agent@acme.com' },
          { site: 'https://acme.atlassian.net', email: 'agent@acme.com' },
        ),
        t,
      ),
    ).toBe('agent@acme.com · acme.atlassian.net');
  });

  it('leaves out a site that is missing or no address, and says nothing before a test', () => {
    expect(
      describeJiraIdentity(connection({ login: 'agent@acme.com' }, { site: '' }), t),
    ).toBe('agent@acme.com');
    expect(
      describeJiraIdentity(
        connection({ login: 'agent@acme.com' }, { site: 'not a site' }),
        t,
      ),
    ).toBe('agent@acme.com');
    expect(
      describeJiraIdentity(
        connection(null, { site: 'https://acme.atlassian.net' }),
        t,
      ),
    ).toBeNull();
  });
});
