import type { ConnectionView } from '@nocobase/app-plugin-connections/client';
import { describe, expect, it } from 'vitest';

import { describeStudioIdentity } from '../../client/identity.js';

/** A connection whose last test kept `identity`, with `settings`. */
function connection(
  identity: Record<string, unknown> | null,
  settings: Record<string, unknown> = {},
): ConnectionView {
  return {
    id: 'c1',
    platform: 'studio',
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

describe('Studio identity line', () => {
  it('gives whom the key belongs to and the server without its path', () => {
    expect(
      describeStudioIdentity(
        connection(
          { login: 'agent@acme.com' },
          { server: 'https://studio.acme.com/main', defaultOwner: null },
        ),
        t,
      ),
    ).toBe('agent@acme.com · studio.acme.com');
    expect(
      describeStudioIdentity(
        connection(
          { login: 'agent@acme.com' },
          { server: 'http://127.0.0.1:13000/main' },
        ),
        t,
      ),
    ).toBe('agent@acme.com · 127.0.0.1:13000');
  });

  it('leaves out a missing server, and says nothing before a test', () => {
    expect(
      describeStudioIdentity(connection({ login: 'agent@acme.com' }), t),
    ).toBe('agent@acme.com');
    expect(
      describeStudioIdentity(
        connection(null, { server: 'https://studio.acme.com/main' }),
        t,
      ),
    ).toBeNull();
  });
});
