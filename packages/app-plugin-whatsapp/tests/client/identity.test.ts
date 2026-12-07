import type { ConnectionView } from '@nocobase/app-plugin-connections/client';
import { describe, expect, it } from 'vitest';

import { describeWhatsappIdentity } from '../../client/identity.js';

/** A connection whose last test kept `identity`, with `settings`. */
function connection(
  identity: Record<string, unknown> | null,
  settings: Record<string, unknown> = {},
): ConnectionView {
  return {
    id: 'c1',
    platform: 'whatsapp',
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

describe('WhatsApp identity line', () => {
  it('names the number and gives it', () => {
    expect(
      describeWhatsappIdentity(
        connection({
          name: 'NocoSupport',
          displayPhone: '+1 555-0100',
          qualityRating: 'GREEN',
        }),
        t,
      ),
    ).toBe('NocoSupport · +1 555-0100');
    expect(
      describeWhatsappIdentity(
        connection({ name: 'NocoSupport', displayPhone: null }),
        t,
      ),
    ).toBe('NocoSupport');
  });

  it('says nothing without a verified name', () => {
    expect(
      describeWhatsappIdentity(
        connection({ name: null, displayPhone: '+1 555-0100' }),
        t,
      ),
    ).toBeNull();
    expect(describeWhatsappIdentity(connection(null), t)).toBeNull();
  });
});
