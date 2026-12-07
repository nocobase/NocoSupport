import type { ConnectionView } from '@nocobase/app-plugin-connections/client';
import { describe, expect, it } from 'vitest';

import { describeLinearIdentity } from '../../client/identity.js';

/** A connection whose last test kept `identity`, with `settings`. */
function connection(
  identity: Record<string, unknown> | null,
  settings: Record<string, unknown> = {},
): ConnectionView {
  return {
    id: 'c1',
    platform: 'linear',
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

describe('Linear identity line', () => {
  it('gives whom the key belongs to and the workspace', () => {
    expect(
      describeLinearIdentity(
        connection({ login: 'agent@acme.com', workspace: 'Acme' }),
        t,
      ),
    ).toBe('agent@acme.com · Acme');
  });

  it('leaves out a workspace a connection tested before it was kept, and says nothing before a test', () => {
    expect(
      describeLinearIdentity(connection({ login: 'agent@acme.com' }), t),
    ).toBe('agent@acme.com');
    expect(describeLinearIdentity(connection({ workspace: 'Acme' }), t)).toBeNull();
    expect(describeLinearIdentity(connection(null), t)).toBeNull();
  });
});
