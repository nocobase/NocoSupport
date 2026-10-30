import { describe, expect, it } from 'vitest';

import {
  inWindow,
  localClock,
  matchAssignmentRule,
  ruleMatches,
  type AssignmentRule,
  type TicketFacts,
} from '../../server/support/assignment.js';

const rule = (
  id: string,
  sort: number,
  extra: Partial<AssignmentRule> = {},
): AssignmentRule => ({
  id,
  name: id,
  sort,
  enabled: true,
  serviceIds: null,
  tagIds: null,
  sources: null,
  priorities: null,
  weekdays: null,
  timeFrom: null,
  timeTo: null,
  timezone: null,
  strategy: 'fixed',
  assigneeIds: ['wang'],
  ...extra,
});

// Thursday 2026-10-29 10:30 in Shanghai is 02:30 UTC.
const ticket: TicketFacts = {
  serviceId: 'standard',
  tagIds: ['billing', 'vip'],
  source: 'portal',
  priority: 'high',
  at: new Date('2026-10-29T02:30:00Z'),
};

describe('assignment rule conditions', () => {
  it('matches each condition, empty meaning any', () => {
    expect(ruleMatches(rule('any', 1), ticket)).toBe(true);
    expect(
      ruleMatches(rule('s', 1, { serviceIds: ['standard'] }), ticket),
    ).toBe(true);
    expect(ruleMatches(rule('s', 1, { serviceIds: ['premium'] }), ticket)).toBe(
      false,
    );
    expect(
      ruleMatches(rule('t', 1, { tagIds: ['vip', 'other'] }), ticket),
    ).toBe(true);
    expect(ruleMatches(rule('t', 1, { tagIds: ['other'] }), ticket)).toBe(
      false,
    );
    expect(ruleMatches(rule('src', 1, { sources: ['portal'] }), ticket)).toBe(
      true,
    );
    expect(ruleMatches(rule('src', 1, { sources: ['manual'] }), ticket)).toBe(
      false,
    );
    expect(
      ruleMatches(rule('p', 1, { priorities: ['urgent', 'high'] }), ticket),
    ).toBe(true);
    expect(ruleMatches(rule('p', 1, { priorities: ['low'] }), ticket)).toBe(
      false,
    );
    expect(ruleMatches(rule('e', 1, { tagIds: [] }), ticket)).toBe(true);
  });

  it('reads the time window in its own time zone', () => {
    expect(localClock(ticket.at, 'Asia/Shanghai')).toEqual({
      weekday: 4,
      minutes: 10 * 60 + 30,
    });
    const office = (timezone: string) =>
      rule('w', 1, {
        weekdays: [1, 2, 3, 4, 5],
        timeFrom: '09:00',
        timeTo: '18:00',
        timezone,
      });
    expect(inWindow(office('Asia/Shanghai'), ticket.at)).toBe(true);
    // The same instant is 22:30 on Wednesday in New York.
    expect(inWindow(office('America/New_York'), ticket.at)).toBe(false);
    expect(inWindow(office('Not/AZone'), ticket.at)).toBe(false);
  });

  it('crosses midnight, the hours after it belonging to the day the window started', () => {
    const night = rule('n', 1, {
      weekdays: [3],
      timeFrom: '22:00',
      timeTo: '08:00',
      timezone: 'America/New_York',
    });
    // Wednesday 22:30 in New York.
    expect(inWindow(night, ticket.at)).toBe(true);
    // Thursday 03:00 in New York: still Wednesday's night.
    expect(inWindow(night, new Date('2026-10-29T07:00:00Z'))).toBe(true);
    // Thursday 08:30 in New York: over.
    expect(inWindow(night, new Date('2026-10-29T12:30:00Z'))).toBe(false);
    // Thursday 23:00 in New York: Thursday is not one of its days.
    expect(inWindow(night, new Date('2026-10-30T03:00:00Z'))).toBe(false);
  });

  it('takes the first enabled matching rule by sort', () => {
    const rules = [
      rule('later', 20),
      rule('off', 1, { enabled: false }),
      rule('manual', 5, { sources: ['manual'] }),
      rule('first', 10, { priorities: ['high'] }),
    ];
    expect(matchAssignmentRule(rules, ticket)?.id).toBe('first');
    expect(matchAssignmentRule(rules, { ...ticket, priority: 'low' })?.id).toBe(
      'later',
    );
    expect(
      matchAssignmentRule([rule('off', 1, { enabled: false })], ticket),
    ).toBe(null);
  });
});
