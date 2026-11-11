import { describe, expect, it } from 'vitest';

import { issueOf } from '../../server/providers/support-github/gateway.js';
import { jiraIssueOf } from '../../server/providers/support-jira/gateway.js';
import { linearIssueOf } from '../../server/providers/support-linear/gateway.js';
import { studioIssueOf } from '../../server/providers/support-studio/gateway.js';

// Who an issue is assigned to, as each platform's answer says it: a name, nobody (null), or nothing said (left out),
// which keeps what the task holds.
describe('the assignee read with an issue', () => {
  it('reads GitHub’s logins, joined, and nobody from an empty list', () => {
    const base = {
      number: 3,
      title: 'T',
      state: 'open',
      html_url: 'https://github.com/o/r/issues/3',
      updated_at: '2026-11-11T00:00:00Z',
    };
    expect(
      issueOf('o/r', {
        ...base,
        assignees: [{ login: 'ada' }, { login: 'bo' }],
      }).assignee,
    ).toBe('ada, bo');
    expect(issueOf('o/r', { ...base, assignees: [] }).assignee).toBeNull();
    expect(issueOf('o/r', { ...base, assignee: null }).assignee).toBeNull();
    expect(issueOf('o/r', base)).not.toHaveProperty('assignee');
  });

  it('reads Linear’s name, else its display name', () => {
    const base = {
      id: 'x',
      identifier: 'ENG-1',
      title: 'T',
      url: 'u',
      updatedAt: '2026-11-11T00:00:00Z',
      state: { type: 'started' },
    };
    expect(
      linearIssueOf({ ...base, assignee: { name: 'Ada Lovelace' } }).assignee,
    ).toBe('Ada Lovelace');
    expect(
      linearIssueOf({ ...base, assignee: { name: '', displayName: 'ada' } })
        .assignee,
    ).toBe('ada');
    expect(linearIssueOf({ ...base, assignee: null }).assignee).toBeNull();
    expect(linearIssueOf(base)).not.toHaveProperty('assignee');
  });

  it('reads Jira’s display name', () => {
    const node = (fields: Record<string, unknown>) => ({
      id: '1',
      key: 'SUP-1',
      fields: {
        summary: 'T',
        updated: '2026-11-11T00:00:00.000+0800',
        ...fields,
      },
    });
    expect(
      jiraIssueOf(
        'https://x.atlassian.net',
        node({ assignee: { displayName: '林浩' } }),
      ).assignee,
    ).toBe('林浩');
    expect(
      jiraIssueOf('https://x.atlassian.net', node({ assignee: null })).assignee,
    ).toBeNull();
    expect(jiraIssueOf('https://x.atlassian.net', node({}))).not.toHaveProperty(
      'assignee',
    );
  });

  it('reads Studio’s owner', () => {
    const base = {
      id: '9',
      identifier: 'PM-9',
      title: 'T',
      statusKey: 'todo',
      updatedAt: '2026-11-11T00:00:00Z',
    };
    expect(
      studioIssueOf('https://s.test/main', {
        ...base,
        owner: { id: '1', name: 'Peipei' },
      }).assignee,
    ).toBe('Peipei');
    expect(
      studioIssueOf('https://s.test/main', { ...base, owner: null }).assignee,
    ).toBeNull();
    expect(studioIssueOf('https://s.test/main', base)).not.toHaveProperty(
      'assignee',
    );
  });
});
