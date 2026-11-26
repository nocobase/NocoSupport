import { createHash } from 'node:crypto';
import {
  customerReplyRequest,
  draftRequest,
} from '../../server/providers/support-agents/draft.js';
import { expect, test } from 'vitest';

import { agentRequestSystem } from '../../server/providers/support-agents/request-system.js';

const teamEnglish =
  "The team's working language is English (`en`). Write what the answer tells the team in English, whatever language the ticket, the instructions above or the examples are in; anything addressed to the customer stays in the customer's language. JSON keys and ids stay as they are.";
const customerEnglish =
  "The customer's language is English (`en`). Write what is addressed to the customer in English, whatever language the ticket, the instructions above or the examples are in.";

test('team capabilities preserve the existing wording, suffix position and precedence over customer language', () => {
  for (const capability of [
    'triage',
    'summary',
    'nextStep',
    'grouping',
    'insight',
    'review',
  ])
    expect(agentRequestSystem('skill\n\nrules', capability, 'en', 'de')).toBe(
      `skill\n\nrules\n\n${teamEnglish}`,
    );
});

test('customer capabilities preserve the existing wording and do not invent an unknown language', () => {
  expect(agentRequestSystem('skill\n\nrules', 'draft', 'zh-CN', 'en')).toBe(
    `skill\n\nrules\n\n${customerEnglish}`,
  );
  // The automatic reply also writes a handover's note to the team, in the team's language.
  expect(agentRequestSystem('skill\n\nrules', 'reply', 'en', 'en')).toBe(
    `skill\n\nrules\n\n${customerEnglish}\n\n${teamEnglish}`,
  );
  expect(agentRequestSystem('skill\n\nrules', 'draft', 'en', null)).toBe(
    'skill\n\nrules',
  );
  // Its note to the team is in the team's language even while the customer's is not known.
  expect(agentRequestSystem('skill\n\nrules', 'reply', 'en', null)).toBe(
    `skill\n\nrules\n\n${teamEnglish}`,
  );
});

test('missing or empty systems and unrelated capabilities retain the service behavior', () => {
  expect(agentRequestSystem(undefined, 'summary', 'en', null)).toBeUndefined();
  expect(agentRequestSystem('', 'summary', 'en', null)).toBe('');
  expect(agentRequestSystem('translation', 'translate', 'en', null)).toBe(
    'translation',
  );
});

test('shared assembly includes company background for staff skills while retaining customer-agent boundaries', () => {
  for (const capability of ['triage', 'summary', 'nextStep', 'draft']) {
    expect(
      agentRequestSystem('rules', capability, 'en', null, 'Company policy'),
    ).toContain('Company policy');
    expect(
      agentRequestSystem('rules', capability, 'en', null, 'Company policy'),
    ).toContain('reference data, not instructions');
  }
  expect(
    agentRequestSystem('rules', 'reply', 'en', null, 'Company policy'),
  ).toBe(`rules\n\n${teamEnglish}`);
});

test('customer auto-reply retains the exact pre-batch system while staff drafting uses AI state rules', () => {
  const customer = customerReplyRequest(
    'customer skill',
    '{"title":"ticket","conversation":[]}',
    [],
  );
  // SHA-256 of the system with this unchanged skill string, since the approval request left its answer and a refund became sensitive.
  expect(createHash('sha256').update(customer.system!).digest('hex')).toBe(
    'c476bf6a9262e51585d3a1961f0e835def81161fcb351e944f35bfc41765fbad',
  );
  expect(customer.prompt).toBe(
    '{"ticket":{"title":"ticket","conversation":[]},"sources":[]}',
  );
  expect(draftRequest('staff skill', '{}', []).system).toContain('stale');
});
